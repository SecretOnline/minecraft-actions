import { describe, expect, it } from "vitest";
import type { MojangVersionManifest } from "../mojang/mojang.js";
import { describeVersionRange, findNewReleases, resolveGameVersions } from "./gameVersions.js";

function manifest(versions: [string, string][]): MojangVersionManifest {
  return {
    latest: { release: "", snapshot: "" },
    versions: versions.map(([id, type]) => ({ id, type, url: "" })),
  };
}

const MANIFEST = manifest([
  ["26.5-rc-1", "snapshot"],
  ["26.4.1", "release"],
  ["26.4.1-pre-1", "snapshot"],
  ["26.4", "release"],
  ["26.3", "release"],
  ["26.2", "release"],
]);

describe("findNewReleases", () => {
  it("returns every release after the newest listed version, oldest first", () => {
    expect(findNewReleases(MANIFEST, ["26.2", "26.3"])).toEqual(["26.4", "26.4.1"]);
  });

  it("ignores snapshots, pre-releases and release candidates", () => {
    expect(findNewReleases(MANIFEST, ["26.4"])).toEqual(["26.4.1"]);
  });

  it("returns nothing when the latest release is already listed", () => {
    expect(findNewReleases(MANIFEST, ["26.3", "26.4", "26.4.1"])).toEqual([]);
  });

  it("uses the newest listed version even if older ones are missing", () => {
    expect(findNewReleases(MANIFEST, ["26.4", "1.0-not-in-manifest"])).toEqual(["26.4.1"]);
  });

  it("throws when no listed version is in the manifest", () => {
    expect(() => findNewReleases(MANIFEST, ["1.0-not-in-manifest"])).toThrow(/1\.0-not-in-manifest/);
  });
});

describe("resolveGameVersions", () => {
  const RANGE_MANIFEST = manifest([
    ["26.4.1", "release"],
    ["26.4", "release"],
    ["26.4-rc-1", "snapshot"],
    ["26.3", "release"],
    ["26.1", "release"],
    ["1.21.11", "release"],
    ["1.21.10", "release"],
    ["1.21.9", "release"],
    ["1.21.8", "release"],
  ]);

  it("expands an inclusive range to releases, oldest first", () => {
    expect(resolveGameVersions(RANGE_MANIFEST, "[1.21.9,26.1]")).toEqual(["1.21.9", "1.21.10", "1.21.11", "26.1"]);
  });

  it("expands an open-ended range up to the latest release", () => {
    expect(resolveGameVersions(RANGE_MANIFEST, "[26.3,)")).toEqual(["26.3", "26.4", "26.4.1"]);
  });

  it("excludes the upper bound of a half-open range", () => {
    expect(resolveGameVersions(RANGE_MANIFEST, "[26.1,26.4)")).toEqual(["26.1", "26.3"]);
  });

  it("combines ranges and plain versions, removing duplicates", () => {
    expect(resolveGameVersions(RANGE_MANIFEST, "26.4.1 [1.21.10,1.21.11], 1.21.11\n[26.4]")).toEqual([
      "1.21.10",
      "1.21.11",
      "26.4",
      "26.4.1",
    ]);
  });

  it("rejects versions that aren't in the manifest", () => {
    expect(() => resolveGameVersions(RANGE_MANIFEST, "26.9")).toThrow(/26\.9/);
  });

  it("rejects ranges it can't read or that match nothing", () => {
    expect(() => resolveGameVersions(RANGE_MANIFEST, "(26.1,26.4]")).toThrow(/Can't read/);
    expect(() => resolveGameVersions(RANGE_MANIFEST, "[27.0,)")).toThrow(/No Minecraft releases/);
  });

  it("rejects empty input", () => {
    expect(() => resolveGameVersions(RANGE_MANIFEST, " ")).toThrow(/No game versions/);
  });
});

describe("describeVersionRange", () => {
  it("shows a single version on its own", () => {
    expect(describeVersionRange(["26.4"])).toBe("26.4");
  });

  it("shows the first and last version of a list", () => {
    expect(describeVersionRange(["26.2", "26.3", "26.4"])).toBe("26.2–26.4");
  });
});
