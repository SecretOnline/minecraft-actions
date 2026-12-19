import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  type CurseforgeGameVersion,
  type CurseforgeGameVersionType,
  resolveLoaderVersionIds,
  resolveMinecraftVersionIds,
} from "./curseforge.js";

function loadFixture<T>(name: string): T {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`../../../test/fixtures/${name}`, import.meta.url)), "utf8")) as T;
}

const types = loadFixture<CurseforgeGameVersionType[]>("curseforge-version-types.json");
const versions = loadFixture<CurseforgeGameVersion[]>("curseforge-versions-trimmed.json");

describe("resolveMinecraftVersionIds", () => {
  it("resolves names across Minecraft types regardless of the type's display name", () => {
    const result = resolveMinecraftVersionIds(types, versions, ["1.21.9", "26.1.2", "26.2", "26.4"]);
    expect(result).toEqual({ ids: [13927, 16082, 16498, 17552], missing: [] });
  });

  it("ignores same-named versions under non-Minecraft types", () => {
    const result = resolveMinecraftVersionIds(types, versions, ["26.4"]);
    expect(result.ids).toEqual([17552]);
    expect(versions.filter((version) => version.name === "26.4").length).toBeGreaterThan(1);
  });

  it("matches snapshot names case-insensitively", () => {
    expect(resolveMinecraftVersionIds(types, versions, ["26.1-Snapshot"]).ids).toEqual([14446]);
  });

  it("reports names that have no Minecraft version", () => {
    const result = resolveMinecraftVersionIds(types, versions, ["26.4", "26.5"]);
    expect(result).toEqual({ ids: [17552], missing: ["26.5"] });
  });
});

describe("resolveLoaderVersionIds", () => {
  it("resolves Modrinth loader names case-insensitively", () => {
    expect(resolveLoaderVersionIds(types, versions, ["fabric", "neoforge"])).toEqual({ ids: [7499, 10150], missing: [] });
  });

  it("leaves out the minecraft loader used by resource packs", () => {
    expect(resolveLoaderVersionIds(types, versions, ["minecraft"])).toEqual({ ids: [], missing: [] });
  });

  it("reports loaders CurseForge doesn't have", () => {
    expect(resolveLoaderVersionIds(types, versions, ["fabric", "rift"])).toEqual({ ids: [7499], missing: ["rift"] });
  });
});
