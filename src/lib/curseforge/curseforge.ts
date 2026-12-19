import { requestJson } from "../http.js";

const UPLOAD_API_BASE = "https://minecraft.curseforge.com/api";
const SITE_API_BASE = "https://www.curseforge.com/api/v1";

export interface CurseforgeGameVersionType {
  id: number;
  name: string;
  slug: string;
}

export interface CurseforgeGameVersion {
  id: number;
  gameVersionTypeID: number;
  name: string;
  slug: string;
}

export type CurseforgeReleaseType = "release" | "beta" | "alpha";

export interface CurseforgeUploadMetadata {
  changelog: string;
  changelogType: "text" | "html" | "markdown";
  displayName: string;
  gameVersions: number[];
  releaseType: CurseforgeReleaseType;
}

export interface CurseforgeProjectFile {
  id: number;
  fileName: string;
  displayName: string;
  gameVersions: string[];
}

export interface ResolvedGameVersions {
  ids: number[];
  missing: string[];
}

function uploadApiHeaders(token: string, userAgent: string): Record<string, string> {
  return { "X-Api-Token": token, "User-Agent": userAgent };
}

export function fetchGameVersionTypes(token: string, userAgent: string): Promise<CurseforgeGameVersionType[]> {
  return requestJson(`${UPLOAD_API_BASE}/game/version-types`, { headers: uploadApiHeaders(token, userAgent) });
}

export function fetchGameVersions(token: string, userAgent: string): Promise<CurseforgeGameVersion[]> {
  return requestJson(`${UPLOAD_API_BASE}/game/versions`, { headers: uploadApiHeaders(token, userAgent) });
}

// Version type names are inconsistent ("Minecraft 26.1" vs "26.2"), but every Minecraft type's slug starts with
// "minecraft-". The same version names also exist under Bukkit and other types, so matching by name alone is wrong.
export function resolveMinecraftVersionIds(
  types: CurseforgeGameVersionType[],
  versions: CurseforgeGameVersion[],
  names: string[],
): ResolvedGameVersions {
  const minecraftTypeIds = new Set(types.filter((type) => type.slug.startsWith("minecraft-")).map((type) => type.id));
  const ids: number[] = [];
  const missing: string[] = [];
  for (const name of names) {
    const match = versions.find(
      (version) => minecraftTypeIds.has(version.gameVersionTypeID) && version.name.toLowerCase() === name.toLowerCase(),
    );
    if (match) {
      ids.push(match.id);
    } else {
      missing.push(name);
    }
  }
  return { ids, missing };
}

// CurseForge resource packs have no loader, so Modrinth's "minecraft" loader is left out.
export function resolveLoaderVersionIds(
  types: CurseforgeGameVersionType[],
  versions: CurseforgeGameVersion[],
  loaders: string[],
): ResolvedGameVersions {
  const loaderTypeIds = new Set(types.filter((type) => type.slug === "modloader").map((type) => type.id));
  const ids: number[] = [];
  const missing: string[] = [];
  for (const loader of loaders.filter((name) => name.toLowerCase() !== "minecraft")) {
    const match = versions.find(
      (version) => loaderTypeIds.has(version.gameVersionTypeID) && version.name.toLowerCase() === loader.toLowerCase(),
    );
    if (match) {
      ids.push(match.id);
    } else {
      missing.push(loader);
    }
  }
  return { ids, missing };
}

export async function uploadFile(
  projectId: number,
  file: { name: string; bytes: Buffer },
  metadata: CurseforgeUploadMetadata,
  token: string,
  userAgent: string,
): Promise<number> {
  const form = new FormData();
  form.append("metadata", JSON.stringify(metadata));
  form.append("file", new Blob([file.bytes], { type: "application/zip" }), file.name);
  const response = await requestJson<{ id: number }>(`${UPLOAD_API_BASE}/projects/${projectId}/upload-file`, {
    method: "POST",
    headers: uploadApiHeaders(token, userAgent),
    body: form,
  });
  return response.id;
}

// The file's game version list is replaced, not merged, so gameVersions must be the complete list.
export async function updateFileGameVersions(
  projectId: number,
  fileId: number,
  gameVersions: number[],
  token: string,
  userAgent: string,
): Promise<void> {
  const form = new FormData();
  form.append("metadata", JSON.stringify({ fileID: fileId, gameVersions }));
  await requestJson(`${UPLOAD_API_BASE}/projects/${projectId}/update-file`, {
    method: "POST",
    headers: uploadApiHeaders(token, userAgent),
    body: form,
  });
}

// Undocumented API used by the CurseForge website. Only lists approved files, newest first.
export async function listProjectFiles(projectId: number, userAgent: string): Promise<CurseforgeProjectFile[]> {
  const response = await requestJson<{ data: CurseforgeProjectFile[] }>(`${SITE_API_BASE}/mods/${projectId}/files`, {
    headers: { "User-Agent": userAgent },
  });
  return response.data.map(({ id, fileName, displayName, gameVersions }) => ({ id, fileName, displayName, gameVersions }));
}
