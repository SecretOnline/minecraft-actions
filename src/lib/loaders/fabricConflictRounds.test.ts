import { describe, expect, it } from "vitest";
import { type PackOperations, settleFabricConflicts } from "./fabricConflictRounds.js";
import type { ConflictFix, ConflictResolution, UnresolvedConflict } from "./fabricConflicts.js";

function conflict(name: string, dependents: [string, "depends" | "breaks", string][]): UnresolvedConflict {
  return {
    name,
    file: `pack/mods/${name}.pw.toml`,
    mod: `${name}-project`,
    installedVersion: "1.0.0",
    dependents: dependents.map(([dependent, relation, range]) => ({
      name: dependent,
      file: `pack/mods/${dependent}.pw.toml`,
      relation,
      range,
    })),
  };
}

function fix(name: string, version: string): ConflictFix {
  return { platform: "modrinth", mod: `${name}-project`, version, name, file: `pack/mods/${name}.pw.toml` };
}

function fakePack(rounds: ConflictResolution[], changedFiles: string[]) {
  const changed = new Set(changedFiles);
  const calls = { installed: [] as string[], reverted: [] as string[], refreshes: 0 };
  let round = 0;
  const ops: PackOperations = {
    readMods: async () => [],
    resolve: async () => rounds[round++] ?? { fixes: [], unresolved: [] },
    install: (f) => {
      calls.installed.push(f.version);
      changed.add(f.file);
    },
    revertToHead: (file) => {
      const wasChanged = changed.delete(file);
      if (wasChanged) {
        calls.reverted.push(file);
      }
      return wasChanged;
    },
    refresh: () => {
      calls.refreshes++;
    },
    log: () => {},
  };
  return { ops, calls };
}

describe("settleFabricConflicts", () => {
  it("does nothing when there are no conflicts", async () => {
    const { ops, calls } = fakePack([], []);
    expect(await settleFabricConflicts(ops, 5)).toEqual({ fixes: [], reverted: [], unresolved: [] });
    expect(calls.refreshes).toBe(0);
  });

  it("keeps reverting until a revert stops exposing new conflicts", async () => {
    const { ops, calls } = fakePack(
      [
        { fixes: [], unresolved: [conflict("iris", [["voxy", "breaks", ">=1.12-"]])] },
        { fixes: [], unresolved: [conflict("iris", [["sodium", "breaks", "<=1.12.0"]])] },
      ],
      ["pack/mods/iris.pw.toml", "pack/mods/voxy.pw.toml", "pack/mods/sodium.pw.toml"],
    );
    const result = await settleFabricConflicts(ops, 5);
    expect(result.fixes).toEqual([]);
    expect(result.unresolved).toEqual([]);
    expect(result.reverted.map((r) => r.name)).toEqual(["iris", "voxy", "sodium"]);
    expect(result.reverted[0].reason).toBe("no version of iris works with voxy (breaks >=1.12-)");
    expect(result.reverted[2].reason).toBe("no version of iris works with sodium (breaks <=1.12.0)");
    expect(calls.refreshes).toBe(2);
  });

  it("applies fixes and checks again", async () => {
    const { ops, calls } = fakePack([{ fixes: [fix("sodium", "v1")], unresolved: [] }], []);
    const result = await settleFabricConflicts(ops, 5);
    expect(result.fixes).toEqual([fix("sodium", "v1")]);
    expect(calls.installed).toEqual(["v1"]);
    expect(calls.refreshes).toBe(1);
  });

  it("drops a fix whose mod is reverted in a later round", async () => {
    const { ops } = fakePack(
      [
        { fixes: [fix("sodium", "v1")], unresolved: [] },
        { fixes: [], unresolved: [conflict("sodium", [["voxy", "depends", "=0.9.3"]])] },
      ],
      [],
    );
    const result = await settleFabricConflicts(ops, 5);
    expect(result.fixes).toEqual([]);
    expect(result.reverted.map((r) => r.name)).toEqual(["sodium"]);
  });

  it("stops and reports conflicts that reverting can't change", async () => {
    const unresolved = [conflict("iris", [["voxy", "breaks", ">=1.12-"]])];
    const { ops } = fakePack([{ fixes: [], unresolved }], []);
    expect(await settleFabricConflicts(ops, 5)).toEqual({ fixes: [], reverted: [], unresolved });
  });

  it("gives up after the round limit", async () => {
    const rounds = Array.from({ length: 10 }, (_, i) => ({ fixes: [fix("sodium", `v${i}`)], unresolved: [] }));
    const { ops } = fakePack(rounds, []);
    await expect(settleFabricConflicts(ops, 3)).rejects.toThrow(/after 3 rounds/);
  });
});
