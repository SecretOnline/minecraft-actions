import type { MojangVersionManifest } from "../mojang/mojang.js";
import { parseMavenRange, versionMatchesRange } from "../version/versionRange.js";

// Returns full releases newer than the newest of the listed versions, oldest first.
export function findNewReleases(manifest: MojangVersionManifest, listedVersions: string[]): string[] {
  const listed = new Set(listedVersions);
  const newestListedIndex = manifest.versions.findIndex((version) => listed.has(version.id));
  if (newestListedIndex === -1) {
    throw new Error(`None of the listed game versions (${listedVersions.join(", ")}) are in the Mojang version manifest`);
  }
  return manifest.versions
    .slice(0, newestListedIndex)
    .filter((version) => version.type === "release")
    .map((version) => version.id)
    .reverse();
}

// Plain versions and Maven ranges like [1.21.9,26.4], separated by whitespace or commas. Returns versions oldest first.
export function resolveGameVersions(manifest: MojangVersionManifest, input: string): string[] {
  const oldestFirst = manifest.versions.map((version) => version.id).reverse();
  const releases = manifest.versions.filter((version) => version.type === "release").map((version) => version.id);
  const selected = new Set<string>();

  for (const token of input.match(/[[(][^\])]*[\])]|[^\s,]+/g) ?? []) {
    if (/^[[(]/.test(token)) {
      const range = parseMavenRange(token);
      if (!range) {
        throw new Error(`Can't read version range ${token}`);
      }
      const matches = releases.filter((release) => versionMatchesRange(release, range));
      if (matches.length === 0) {
        throw new Error(`No Minecraft releases match ${token}`);
      }
      for (const match of matches) {
        selected.add(match);
      }
    } else if (oldestFirst.includes(token)) {
      selected.add(token);
    } else {
      throw new Error(`${token} isn't in the Mojang version manifest`);
    }
  }

  if (selected.size === 0) {
    throw new Error("No game versions given");
  }
  return [...selected].sort((a, b) => oldestFirst.indexOf(a) - oldestFirst.indexOf(b));
}

export function describeVersionRange(versions: string[]): string {
  if (versions.length === 0) {
    throw new Error("No game versions given");
  }
  const first = versions[0];
  const last = versions[versions.length - 1];
  return first === last ? first : `${first}–${last}`;
}
