import type { ModrinthVersion } from "./modrinthVersions.js";

export interface ModrinthVersionSource {
  latest(projectId: string): Promise<ModrinthVersion>;
  version(versionId: string): Promise<ModrinthVersion>;
}

interface Pending {
  projectId: string | null;
  versionId: string | null;
}

export async function resolveRequiredVersions(
  projects: string[],
  source: ModrinthVersionSource,
): Promise<ModrinthVersion[]> {
  const resolved = new Map<string, ModrinthVersion>();
  const queue: Pending[] = projects.map((projectId) => ({ projectId, versionId: null }));

  for (let next = queue.shift(); next; next = queue.shift()) {
    if (next.projectId && resolved.has(next.projectId)) {
      continue;
    }
    const version = next.versionId
      ? await source.version(next.versionId)
      : await source.latest(next.projectId as string);
    if (resolved.has(version.projectId)) {
      continue;
    }
    resolved.set(version.projectId, version);

    for (const dependency of version.dependencies) {
      if (dependency.dependencyType === "required" && (dependency.projectId || dependency.versionId)) {
        queue.push({ projectId: dependency.projectId, versionId: dependency.versionId });
      }
    }
  }

  return [...resolved.values()];
}

export function primaryFile(version: ModrinthVersion) {
  const file = version.files.find((candidate) => candidate.primary) ?? version.files[0];
  if (!file) {
    throw new Error(`Modrinth version ${version.id} (${version.versionNumber}) has no files`);
  }
  return file;
}
