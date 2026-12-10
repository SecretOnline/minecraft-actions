import * as core from "@actions/core";
import { fetchVersionManifest, findVersionEntry } from "./mojang/mojang.js";
import { deriveNeoForgePrefix } from "./loaders/neoforge.js";
import { compareVersions } from "./version/versionRange.js";

export interface ToolchainVersions {
  minecraftVersion: string;
  javaVersion: number;
  numericVersion: string;
  fabricLoaderVersion: string;
  fabricApiVersion: string;
  neoforgeVersion: string;
  neoformVersion: string;
}

async function fetchText(url: string, userAgent: string): Promise<string> {
  const response = await fetch(url, { headers: { "User-Agent": userAgent } });
  if (!response.ok) {
    throw new Error(`Request to ${url} failed with status ${response.status}`);
  }
  return response.text();
}

async function fetchJson<T>(url: string, userAgent: string): Promise<T> {
  return JSON.parse(await fetchText(url, userAgent)) as T;
}

interface MojangVersionData {
  javaVersion: { majorVersion: number };
}

interface FabricLoaderVersion {
  version: string;
  stable: boolean;
}

interface NeoforgedVersions {
  versions: string[];
}

export async function resolveToolchainVersions(
  inputMcVersion: string,
  userAgent: string,
): Promise<ToolchainVersions> {
  core.startGroup("Minecraft version");
  const manifest = await fetchVersionManifest(userAgent);
  const minecraftVersion = inputMcVersion || manifest.latest.release;
  if (!inputMcVersion) {
    core.info(`No version specified, using latest release: ${minecraftVersion}`);
  }

  const versionEntry = findVersionEntry(manifest, minecraftVersion);
  if (!versionEntry) {
    throw new Error(`Could not find Minecraft version ${minecraftVersion} in version manifest`);
  }

  const versionData = await fetchJson<MojangVersionData>(versionEntry.url, userAgent);
  const javaVersion = versionData.javaVersion.majorVersion;
  const numericVersion = minecraftVersion.replace(/-(snapshot|pre|rc).*$/, "");

  core.info(`Minecraft version: ${minecraftVersion}`);
  core.info(`Numeric version: ${numericVersion}`);
  core.info(`Java version: ${javaVersion}`);
  core.endGroup();

  core.startGroup("Fabric Loader");
  const loaderVersions = await fetchJson<FabricLoaderVersion[]>(
    "https://meta.fabricmc.net/v2/versions/loader",
    userAgent,
  );
  const fabricLoaderVersion = loaderVersions.find((v) => v.stable)?.version;
  if (!fabricLoaderVersion) {
    throw new Error("Could not find a stable Fabric Loader version");
  }
  core.info(`Fabric Loader: ${fabricLoaderVersion}`);
  core.endGroup();

  core.startGroup("Fabric API");
  const fabricMetadata = await fetchText(
    "https://maven.fabricmc.net/net/fabricmc/fabric-api/fabric-api/maven-metadata.xml",
    userAgent,
  );
  const fabricVersions = [...fabricMetadata.matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1]);
  const fabricApiVersion = fabricVersions
    .filter((v) => v.endsWith(`+${numericVersion}`))
    .sort(compareVersions)
    .at(-1);
  if (!fabricApiVersion) {
    throw new Error(`Could not find Fabric API version for Minecraft ${numericVersion}`);
  }
  core.info(`Fabric API: ${fabricApiVersion}`);
  core.endGroup();

  core.startGroup("NeoForge");
  const neoforgeData = await fetchJson<NeoforgedVersions>(
    "https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge",
    userAgent,
  );
  const neoforgePrefix = deriveNeoForgePrefix(numericVersion);
  const snapshotMatch = minecraftVersion.match(/-snapshot-(\d+)$/);
  let neoforgeVersion: string | undefined;
  if (snapshotMatch) {
    const snapshotSuffix = `+snapshot-${snapshotMatch[1]}`;
    neoforgeVersion = neoforgeData.versions
      .filter((v) => v.startsWith(neoforgePrefix) && v.endsWith(snapshotSuffix))
      .at(-1);
  } else {
    neoforgeVersion = neoforgeData.versions
      .filter((v) => v.startsWith(neoforgePrefix) && !v.includes("+snapshot"))
      .at(-1);
  }
  if (!neoforgeVersion) {
    throw new Error(`Could not find NeoForge version for Minecraft ${minecraftVersion}`);
  }
  core.info(`NeoForge: ${neoforgeVersion}`);
  core.endGroup();

  core.startGroup("NeoForm");
  const neoformData = await fetchJson<NeoforgedVersions>(
    "https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoform",
    userAgent,
  );
  const neoformVersion = neoformData.versions.filter((v) => v.startsWith(`${minecraftVersion}-`)).at(-1);
  if (!neoformVersion) {
    throw new Error(`Could not find NeoForm version for Minecraft ${minecraftVersion}`);
  }
  core.info(`NeoForm: ${neoformVersion}`);
  core.endGroup();

  return {
    minecraftVersion,
    javaVersion,
    numericVersion,
    fabricLoaderVersion,
    fabricApiVersion,
    neoforgeVersion,
    neoformVersion,
  };
}
