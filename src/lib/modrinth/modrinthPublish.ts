import { request, requestJson } from "../http.js";

export const MODRINTH_API_BASE = "https://api.modrinth.com/v2";

export interface ModrinthClient {
  apiBase: string;
  token: string;
  userAgent: string;
}

export interface ModrinthProject {
  id: string;
  slug: string;
  projectType: string;
  iconUrl: string | null;
}

export interface ModrinthOwnVersion {
  id: string;
  versionNumber: string;
  versionType: string;
  status: string;
  gameVersions: string[];
  primaryFileName: string | undefined;
}

export interface NewModrinthVersion {
  projectId: string;
  name: string;
  versionNumber: string;
  changelog: string;
  gameVersions: string[];
  loaders: string[];
  versionType: "release" | "beta" | "alpha";
  status: "listed" | "draft";
}

function headers(client: ModrinthClient): Record<string, string> {
  return { Authorization: client.token, "User-Agent": client.userAgent };
}

export async function getAuthenticatedUsername(client: ModrinthClient): Promise<string> {
  const user = await requestJson<{ username: string }>(`${client.apiBase}/user`, { headers: headers(client) });
  return user.username;
}

export async function getProject(client: ModrinthClient, projectId: string): Promise<ModrinthProject> {
  const raw = await requestJson<{ id: string; slug: string; project_type: string; icon_url: string | null }>(
    `${client.apiBase}/project/${encodeURIComponent(projectId)}`,
    { headers: headers(client) },
  );
  return { id: raw.id, slug: raw.slug, projectType: raw.project_type, iconUrl: raw.icon_url };
}

export async function listGameVersionTags(client: ModrinthClient): Promise<string[]> {
  const tags = await requestJson<{ version: string }[]>(`${client.apiBase}/tag/game_version`, {
    headers: { "User-Agent": client.userAgent },
  });
  return tags.map((tag) => tag.version);
}

// Uses the token so that draft and unlisted versions are included, and returns them newest first.
export async function listOwnProjectVersions(client: ModrinthClient, projectId: string): Promise<ModrinthOwnVersion[]> {
  const raw = await requestJson<
    {
      id: string;
      version_number: string;
      version_type: string;
      status: string;
      game_versions: string[];
      files: { filename: string; primary: boolean }[];
    }[]
  >(`${client.apiBase}/project/${encodeURIComponent(projectId)}/version`, { headers: headers(client) });
  return raw.map((version) => ({
    id: version.id,
    versionNumber: version.version_number,
    versionType: version.version_type,
    status: version.status,
    gameVersions: version.game_versions,
    primaryFileName: (version.files.find((file) => file.primary) ?? version.files[0])?.filename,
  }));
}

export async function createVersion(
  client: ModrinthClient,
  version: NewModrinthVersion,
  file: { name: string; bytes: Buffer },
): Promise<string> {
  const data = {
    project_id: version.projectId,
    name: version.name,
    version_number: version.versionNumber,
    changelog: version.changelog,
    game_versions: version.gameVersions,
    loaders: version.loaders,
    version_type: version.versionType,
    status: version.status,
    featured: false,
    dependencies: [],
    file_parts: ["file"],
    primary_file: "file",
  };
  const form = new FormData();
  form.append("data", JSON.stringify(data));
  form.append("file", new Blob([file.bytes], { type: "application/zip" }), file.name);
  const created = await requestJson<{ id: string }>(`${client.apiBase}/version`, {
    method: "POST",
    headers: headers(client),
    body: form,
  });
  return created.id;
}

export async function modifyVersion(
  client: ModrinthClient,
  versionId: string,
  changes: { status?: "listed"; game_versions?: string[] },
): Promise<void> {
  await request(`${client.apiBase}/version/${encodeURIComponent(versionId)}`, {
    method: "PATCH",
    headers: { ...headers(client), "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
}

export async function deleteVersion(client: ModrinthClient, versionId: string): Promise<void> {
  await request(`${client.apiBase}/version/${encodeURIComponent(versionId)}`, {
    method: "DELETE",
    headers: headers(client),
  });
}

export function modrinthVersionUrl(project: ModrinthProject, versionId: string): string {
  return `https://modrinth.com/${project.projectType}/${project.slug}/version/${versionId}`;
}
