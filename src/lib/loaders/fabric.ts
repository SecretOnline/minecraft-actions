export interface FabricVersionEntry {
  version: string;
  stable: boolean;
}

export function findLatestStableFabricVersion(versions: FabricVersionEntry[]): string | undefined {
  return versions.find((v) => v.stable)?.version;
}

export function buildFabricServerJarUrl(mcVersion: string, loaderVersion: string, installerVersion: string): string {
  return `https://meta.fabricmc.net/v2/versions/loader/${mcVersion}/${loaderVersion}/${installerVersion}/server/jar`;
}

async function fetchJson<T>(url: string, userAgent: string): Promise<T> {
  const response = await fetch(url, { headers: { "User-Agent": userAgent } });
  if (!response.ok) {
    throw new Error(`Request to ${url} failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export function fetchFabricLoaderVersions(userAgent: string): Promise<FabricVersionEntry[]> {
  return fetchJson<FabricVersionEntry[]>("https://meta.fabricmc.net/v2/versions/loader", userAgent);
}

export function fetchFabricInstallerVersions(userAgent: string): Promise<FabricVersionEntry[]> {
  return fetchJson<FabricVersionEntry[]>("https://meta.fabricmc.net/v2/versions/installer", userAgent);
}

export interface FabricProfileLibrary {
  name: string;
  url: string;
  sha1?: string;
  size?: number;
}

export interface FabricProfile {
  id: string;
  inheritsFrom: string;
  mainClass: string;
  arguments: { game: string[]; jvm: string[] };
  libraries: FabricProfileLibrary[];
}

export function fetchFabricProfile(mcVersion: string, loaderVersion: string, userAgent: string): Promise<FabricProfile> {
  return fetchJson<FabricProfile>(
    `https://meta.fabricmc.net/v2/versions/loader/${mcVersion}/${loaderVersion}/profile/json`,
    userAgent,
  );
}

/**
 * Converts a Maven coordinate ("group:artifact:version[:classifier]") into the standard
 * Maven repository layout path ("group/with/slashes/artifact/version/artifact-version[-classifier].jar").
 */
export function mavenCoordinateToPath(coordinate: string): string {
  const [group, artifact, version, classifier] = coordinate.split(":");
  const groupPath = group.replace(/\./g, "/");
  const suffix = classifier ? `-${classifier}` : "";
  return `${groupPath}/${artifact}/${version}/${artifact}-${version}${suffix}.jar`;
}

export function buildFabricLibraryUrl(library: FabricProfileLibrary): string {
  const base = library.url.endsWith("/") ? library.url : `${library.url}/`;
  return base + mavenCoordinateToPath(library.name);
}

export type FabricModDepends = Record<string, string[]>;

export interface FabricModInfo {
  id: string;
  version: string;
  depends: FabricModDepends;
  breaks: FabricModDepends;
  provides: string[];
}

interface FabricModJsonShape {
  id?: string;
  version?: string;
  depends?: Record<string, string | string[]>;
  breaks?: Record<string, string | string[]>;
  provides?: unknown;
}

// Fabric Loader's JSON reader accepts raw control characters in strings (e.g. EMF 3.3.16's multi-line description).
function escapeControlCharactersInStrings(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const char of json) {
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      } else if (char < " ") {
        out += `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;
        continue;
      }
    } else if (char === '"') {
      inString = true;
    }
    out += char;
  }
  return out;
}

function normaliseRanges(ranges: Record<string, string | string[]> | undefined): FabricModDepends {
  const normalised: FabricModDepends = {};
  for (const [modId, range] of Object.entries(ranges ?? {})) {
    normalised[modId] = Array.isArray(range) ? range : [range];
  }
  return normalised;
}

export function parseFabricModJson(jsonContent: string): FabricModInfo {
  const parsed = JSON.parse(escapeControlCharactersInStrings(jsonContent)) as FabricModJsonShape;

  if (!parsed.id || !parsed.version) {
    throw new Error("Malformed fabric.mod.json: missing id or version");
  }

  const depends = normaliseRanges(parsed.depends);
  const breaks = normaliseRanges(parsed.breaks);

  const provides = Array.isArray(parsed.provides)
    ? parsed.provides.filter((id): id is string => typeof id === "string")
    : [];

  return { id: parsed.id, version: parsed.version, depends, breaks, provides };
}
