import { describe, expect, it } from "vitest";
import { primaryFile, resolveRequiredVersions, type ModrinthVersionSource } from "./modrinthDependencies.js";
import type { ModrinthDependency, ModrinthVersion } from "./modrinthVersions.js";

function version(id: string, projectId: string, dependencies: ModrinthDependency[] = []): ModrinthVersion {
  return {
    id,
    projectId,
    versionNumber: `${id}-number`,
    versionType: "release",
    datePublished: "2026-01-01T00:00:00Z",
    gameVersions: ["26.3"],
    loaders: ["fabric"],
    files: [{ url: `https://cdn.modrinth.com/${id}.jar`, filename: `${id}.jar`, primary: true, sha1: "0" }],
    dependencies,
  };
}

function required(projectId: string | null, versionId: string | null = null): ModrinthDependency {
  return { projectId, versionId, dependencyType: "required" };
}

function sourceOf(latestByProject: Record<string, ModrinthVersion>, byVersionId: Record<string, ModrinthVersion> = {}) {
  const calls: string[] = [];
  const source: ModrinthVersionSource = {
    latest: async (projectId) => {
      calls.push(`latest:${projectId}`);
      const found = latestByProject[projectId];
      if (!found) throw new Error(`no version of ${projectId}`);
      return found;
    },
    version: async (versionId) => {
      calls.push(`version:${versionId}`);
      const found = byVersionId[versionId];
      if (!found) throw new Error(`no version ${versionId}`);
      return found;
    },
  };
  return { source, calls };
}

describe("resolveRequiredVersions", () => {
  it("follows required dependencies transitively", async () => {
    const { source } = sourceOf({
      bop: version("bop1", "BOP", [required("TB"), required("GC")]),
      TB: version("tb1", "TB", [required("GC")]),
      GC: version("gc1", "GC"),
    });
    const ids = (await resolveRequiredVersions(["bop"], source)).map((v) => v.id);
    expect(ids).toEqual(["bop1", "tb1", "gc1"]);
  });

  it("ignores dependencies that are not required", async () => {
    const { source } = sourceOf({
      a: version("a1", "A", [
        { projectId: "OPT", versionId: null, dependencyType: "optional" },
        { projectId: "BAD", versionId: null, dependencyType: "incompatible" },
        { projectId: "EMB", versionId: null, dependencyType: "embedded" },
      ]),
    });
    expect((await resolveRequiredVersions(["a"], source)).map((v) => v.id)).toEqual(["a1"]);
  });

  it("installs a project once when it is named by slug and depended on by ID", async () => {
    const { source } = sourceOf({
      "tiny-flowers": version("tf1", "TF"),
      bop: version("bop1", "BOP", [required("TF")]),
      TF: version("tf1", "TF"),
    });
    const ids = (await resolveRequiredVersions(["bop", "tiny-flowers"], source)).map((v) => v.id);
    expect(ids).toEqual(["bop1", "tf1"]);
  });

  it("uses the pinned version when a dependency names one", async () => {
    const { source, calls } = sourceOf({ a: version("a1", "A", [required("LIB", "lib-old")]) }, { "lib-old": version("lib-old", "LIB") });
    expect((await resolveRequiredVersions(["a"], source)).map((v) => v.id)).toEqual(["a1", "lib-old"]);
    expect(calls).toEqual(["latest:a", "version:lib-old"]);
  });

  it("propagates lookup failures", async () => {
    const { source } = sourceOf({ a: version("a1", "A", [required("MISSING")]) });
    await expect(resolveRequiredVersions(["a"], source)).rejects.toThrow("no version of MISSING");
  });
});

describe("primaryFile", () => {
  it("prefers the file marked primary", () => {
    const v = version("a1", "A");
    v.files = [
      { url: "u1", filename: "sources.jar", primary: false, sha1: "1" },
      { url: "u2", filename: "mod.jar", primary: true, sha1: "2" },
    ];
    expect(primaryFile(v).filename).toBe("mod.jar");
  });

  it("falls back to the first file", () => {
    const v = version("a1", "A");
    v.files = [{ url: "u1", filename: "mod.jar", primary: false, sha1: "1" }];
    expect(primaryFile(v).filename).toBe("mod.jar");
  });

  it("throws when there are no files", () => {
    const v = version("a1", "A");
    v.files = [];
    expect(() => primaryFile(v)).toThrow("has no files");
  });
});
