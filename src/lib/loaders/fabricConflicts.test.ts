import { describe, expect, it } from "vitest";
import type { FabricModInfo } from "./fabric.js";
import {
  type CandidateVersion,
  type ConflictResolverSources,
  type InstalledFabricMod,
  resolveFabricConflicts,
} from "./fabricConflicts.js";

function toDepends(depends: Record<string, string | string[]>): Record<string, string[]> {
  return Object.fromEntries(Object.entries(depends).map(([id, range]) => [id, Array.isArray(range) ? range : [range]]));
}

function mod(
  id: string,
  version: string,
  depends: Record<string, string | string[]> = {},
  provides: string[] = [],
  breaks: Record<string, string | string[]> = {},
): InstalledFabricMod {
  return {
    name: id,
    file: `pack/mods/${id}.pw.toml`,
    projectId: `${id}-project`,
    versionId: `${id}-${version}`,
    info: { id, version, depends: toDepends(depends), breaks: toDepends(breaks), provides },
  };
}

function candidate(id: string, version: string, versionType: CandidateVersion["versionType"] = "release") {
  return { id: `${id}-${version}`, versionType, fileUrl: `https://cdn/${id}-${version}.jar` };
}

function sources(
  candidates: Record<string, CandidateVersion[]>,
  jars: Record<string, FabricModInfo>,
): ConflictResolverSources & { read: string[] } {
  const read: string[] = [];
  return {
    read,
    listCandidates: async (projectId) => candidates[projectId] ?? [],
    readModInfo: async (url) => {
      read.push(url);
      return jars[url];
    },
    log: () => {},
  };
}

describe("resolveFabricConflicts", () => {
  it("reports nothing when every range is satisfied", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: ">=0.6.0" }), mod("sodium", "0.6.1")],
      sources({}, {}),
      { maxVersionsToSearch: 10 },
    );
    expect(result).toEqual({ fixes: [], unresolved: [] });
  });

  it("picks the newest version that satisfies every range", async () => {
    const src = sources(
      {
        "sodium-project": [candidate("sodium", "0.8.0"), candidate("sodium", "0.7.2"), candidate("sodium", "0.7.1")],
      },
      {
        "https://cdn/sodium-0.7.2.jar": { id: "sodium", version: "0.7.2", depends: {}, breaks: {}, provides: [] },
        "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: {}, breaks: {}, provides: [] },
      },
    );
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: ">=0.7.0 <0.8.0" }), mod("sodium", "0.8.0")],
      src,
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes).toEqual([
      { platform: "modrinth", mod: "sodium-project", version: "sodium-0.7.2", name: "sodium", file: "pack/mods/sodium.pw.toml" },
    ]);
    expect(result.unresolved).toEqual([]);
    expect(src.read).not.toContain("https://cdn/sodium-0.8.0.jar");
  });

  it("reports an unresolved conflict with the dependents whose ranges fail", async () => {
    const result = await resolveFabricConflicts(
      [
        mod("voxy", "1.0.0", { sodium: "~0.7.0" }),
        mod("other", "1.0.0", { sodium: "*" }),
        mod("sodium", "0.8.0"),
      ],
      sources({ "sodium-project": [candidate("sodium", "0.8.0")] }, {}),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes).toEqual([]);
    expect(result.unresolved).toEqual([
      {
        name: "sodium",
        file: "pack/mods/sodium.pw.toml",
        mod: "sodium-project",
        installedVersion: "0.8.0",
        dependents: [{ name: "voxy", file: "pack/mods/voxy.pw.toml", relation: "depends", range: "~0.7.0" }],
      },
    ]);
  });

  it("only searches max-versions-to-search candidates", async () => {
    const src = sources(
      { "sodium-project": [candidate("sodium", "0.8.1"), candidate("sodium", "0.7.0")] },
      {
        "https://cdn/sodium-0.8.1.jar": { id: "sodium", version: "0.8.1", depends: {}, breaks: {}, provides: [] },
        "https://cdn/sodium-0.7.0.jar": { id: "sodium", version: "0.7.0", depends: {}, breaks: {}, provides: [] },
      },
    );
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "~0.7.0" }), mod("sodium", "0.8.0")],
      src,
      { maxVersionsToSearch: 1 },
    );
    expect(result.unresolved).toHaveLength(1);
    expect(src.read).toEqual(["https://cdn/sodium-0.8.1.jar"]);
  });

  it("rejects a candidate whose own requirements aren't met", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "~0.7.0" }), mod("sodium", "0.8.0"), mod("fabric-api", "0.140.0")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.2"), candidate("sodium", "0.7.1")] },
        {
          "https://cdn/sodium-0.7.2.jar": { id: "sodium", version: "0.7.2", depends: { "fabric-api": ["<0.130.0"] }, breaks: {}, provides: [] },
          "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: { "fabric-api": [">=0.120.0"] }, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.1"]);
  });

  it("passes an array-valued range if any element passes", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: ["=0.7.0", "=0.7.1"] }), mod("sodium", "0.7.1")],
      sources({}, {}),
      { maxVersionsToSearch: 10 },
    );
    expect(result).toEqual({ fixes: [], unresolved: [] });
  });

  it("skips requirements Fabric can't parse", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: ">1.x" }), mod("sodium", "0.5.0")],
      sources({}, {}),
      { maxVersionsToSearch: 10 },
    );
    expect(result).toEqual({ fixes: [], unresolved: [] });
  });

  it("ignores pre-release candidates when the installed version is a release", async () => {
    const src = sources(
      {
        "sodium-project": [
          candidate("sodium", "0.8.0"),
          candidate("sodium", "0.7.3-beta.1", "beta"),
          candidate("sodium", "0.7.2"),
        ],
      },
      {
        "https://cdn/sodium-0.7.3-beta.1.jar": { id: "sodium", version: "0.7.3-beta.1", depends: {}, breaks: {}, provides: [] },
        "https://cdn/sodium-0.7.2.jar": { id: "sodium", version: "0.7.2", depends: {}, breaks: {}, provides: [] },
      },
    );
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: ">=0.7.0-0 <0.8.0" }), mod("sodium", "0.8.0")],
      src,
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.2"]);
  });

  it("allows pre-release candidates when the installed version is a pre-release", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: ">=0.7.0-0 <0.8.0" }), mod("sodium", "0.9.0-alpha.1")],
      sources(
        {
          "sodium-project": [candidate("sodium", "0.9.0-alpha.1", "alpha"), candidate("sodium", "0.7.3-beta.1", "beta")],
        },
        { "https://cdn/sodium-0.7.3-beta.1.jar": { id: "sodium", version: "0.7.3-beta.1", depends: {}, breaks: {}, provides: [] } },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.3-beta.1"]);
  });

  it("uses Fabric's caret semantics for 0.x versions", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "^0.6.0" }), mod("sodium", "0.8.12+mc1.21.11")],
      sources({}, {}),
      { maxVersionsToSearch: 10 },
    );
    expect(result).toEqual({ fixes: [], unresolved: [] });
  });

  it("picks the highest matching version even if an older line was published later", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("sodium", "0.8.0")],
      sources(
        { "sodium-project": [candidate("sodium", "0.6.14"), candidate("sodium", "0.7.2")] },
        {
          "https://cdn/sodium-0.6.14.jar": { id: "sodium", version: "0.6.14", depends: {}, breaks: {}, provides: [] },
          "https://cdn/sodium-0.7.2.jar": { id: "sodium", version: "0.7.2", depends: {}, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.2"]);
  });

  it("requires a candidate to satisfy dependents whose ranges the installed version already met", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("other", "1.0.0", { sodium: ">=0.7.2" }), mod("sodium", "0.8.0")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.1")] },
        { "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: {}, breaks: {}, provides: [] } },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes).toEqual([]);
    expect(result.unresolved[0].dependents.map((d) => d.name)).toEqual(["voxy"]);
  });

  it("skips candidates whose jar has a different mod id", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("sodium", "0.8.0")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.2")] },
        { "https://cdn/sodium-0.7.2.jar": { id: "not-sodium", version: "0.7.2", depends: {}, breaks: {}, provides: [] } },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes).toEqual([]);
    expect(result.unresolved).toHaveLength(1);
  });

  it("falls back to the jar's prerelease tag when the installed version isn't listed", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("sodium", "0.9.0-beta.1")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.3-alpha.1", "alpha"), candidate("sodium", "0.7.2-beta.1", "beta")] },
        {
          "https://cdn/sodium-0.7.3-alpha.1.jar": { id: "sodium", version: "0.7.3-alpha.1", depends: {}, breaks: {}, provides: [] },
          "https://cdn/sodium-0.7.2-beta.1.jar": { id: "sodium", version: "0.7.2-beta.1", depends: {}, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.2-beta.1"]);
  });

  it("rejects candidates that need a newer Fabric Loader than the pack has", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("sodium", "0.8.0")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.2"), candidate("sodium", "0.7.1")] },
        {
          "https://cdn/sodium-0.7.2.jar": { id: "sodium", version: "0.7.2", depends: { fabricloader: [">=0.17.0"] }, breaks: {}, provides: [] },
          "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: { fabricloader: [">=0.16.0"] }, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10, environment: { fabricloader: "0.16.10" } },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.1"]);
  });

  it("drops fixes that conflict with each other", async () => {
    const result = await resolveFabricConflicts(
      [
        mod("voxy", "1.0.0", { sodium: "<0.8.0" }),
        mod("other", "1.0.0", { "fabric-api": "<0.115.0" }),
        mod("sodium", "0.8.0"),
        mod("fabric-api", "0.130.0"),
      ],
      sources(
        {
          "sodium-project": [candidate("sodium", "0.7.1")],
          "fabric-api-project": [candidate("fabric-api", "0.110.0")],
        },
        {
          "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: { "fabric-api": [">=0.120.0"] }, breaks: {}, provides: [] },
          "https://cdn/fabric-api-0.110.0.jar": { id: "fabric-api", version: "0.110.0", depends: {}, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.name)).toEqual(["fabric-api"]);
    expect(result.unresolved.map((u) => u.name)).toEqual(["sodium"]);
  });

  it("checks dependencies on ids another mod provides", async () => {
    const result = await resolveFabricConflicts(
      [mod("continuity", "1.0.0", { indium: ">=1.0.0" }), mod("sodium", "0.6.0", {}, ["indium"])],
      sources({ "sodium-project": [] }, {}),
      { maxVersionsToSearch: 10 },
    );
    expect(result.unresolved).toEqual([
      {
        name: "sodium",
        file: "pack/mods/sodium.pw.toml",
        mod: "sodium-project",
        installedVersion: "0.6.0",
        dependents: [{ name: "continuity", file: "pack/mods/continuity.pw.toml", relation: "depends", range: ">=1.0.0" }],
      },
    ]);
  });

  it("doesn't treat a non-pre-release suffix as beta when the installed version isn't listed", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("sodium", "0.9.0-fabric")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.2-beta.1", "beta"), candidate("sodium", "0.7.1")] },
        {
          "https://cdn/sodium-0.7.2-beta.1.jar": { id: "sodium", version: "0.7.2-beta.1", depends: {}, breaks: {}, provides: [] },
          "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: {}, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.1"]);
  });

  it("ignores depends keys that match Object prototype properties", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("sodium", "0.8.0")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.1")] },
        { "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: { constructor: ["*"] }, breaks: {}, provides: [] } },
      ),
      { maxVersionsToSearch: 10, environment: { fabricloader: "0.16.10" } },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.1"]);
  });

  it("reports a mod whose version another mod breaks", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "0.2.21-beta", {}, [], { iris: ">=1.12-" }), mod("iris", "1.12.3+mc26.3")],
      sources({ "iris-project": [] }, {}),
      { maxVersionsToSearch: 10 },
    );
    expect(result.unresolved).toEqual([
      {
        name: "iris",
        file: "pack/mods/iris.pw.toml",
        mod: "iris-project",
        installedVersion: "1.12.3+mc26.3",
        dependents: [{ name: "voxy", file: "pack/mods/voxy.pw.toml", relation: "breaks", range: ">=1.12-" }],
      },
    ]);
  });

  it("fixes a broken mod with the newest version outside the breaks range", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "0.2.21-beta", {}, [], { iris: ">=1.12-" }), mod("iris", "1.12.3+mc26.3")],
      sources(
        {
          "iris-project": [candidate("iris", "1.12.3"), candidate("iris", "1.12.0"), candidate("iris", "1.11.7")],
        },
        {
          "https://cdn/iris-1.12.0.jar": { id: "iris", version: "1.12.0+mc26.3", depends: {}, breaks: {}, provides: [] },
          "https://cdn/iris-1.11.7.jar": { id: "iris", version: "1.11.7+mc26.3", depends: {}, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["iris-1.11.7"]);
  });

  it("rejects a candidate that breaks an installed mod", async () => {
    const result = await resolveFabricConflicts(
      [mod("voxy", "1.0.0", { sodium: "<0.8.0" }), mod("sodium", "0.8.0"), mod("iris", "1.12.0")],
      sources(
        { "sodium-project": [candidate("sodium", "0.7.2"), candidate("sodium", "0.7.1")] },
        {
          "https://cdn/sodium-0.7.2.jar": { id: "sodium", version: "0.7.2", depends: {}, breaks: { iris: [">=1.12"] }, provides: [] },
          "https://cdn/sodium-0.7.1.jar": { id: "sodium", version: "0.7.1", depends: {}, breaks: {}, provides: [] },
        },
      ),
      { maxVersionsToSearch: 10 },
    );
    expect(result.fixes.map((f) => f.version)).toEqual(["sodium-0.7.1"]);
  });
});
