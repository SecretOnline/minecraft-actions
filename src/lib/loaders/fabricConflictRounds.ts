import type { ConflictFix, ConflictResolution, InstalledFabricMod, UnresolvedConflict } from "./fabricConflicts.js";

export interface PackOperations {
  readMods(): Promise<InstalledFabricMod[]>;
  resolve(mods: InstalledFabricMod[]): Promise<ConflictResolution>;
  install(fix: ConflictFix): void;
  /** Returns whether the file changed. */
  revertToHead(file: string): boolean;
  refresh(): void;
  log(message: string): void;
}

export interface RevertedMod {
  name: string;
  file: string;
  reason: string;
}

export interface SettledPack {
  fixes: ConflictFix[];
  reverted: RevertedMod[];
  unresolved: UnresolvedConflict[];
}

export function describeConflict(conflict: UnresolvedConflict): string {
  const requirements = conflict.dependents.map((d) => `${d.name} (${d.relation} ${d.range})`).join(", ");
  return `no version of ${conflict.name} works with ${requirements}`;
}

export async function settleFabricConflicts(ops: PackOperations, maxRounds: number): Promise<SettledPack> {
  const fixes = new Map<string, ConflictFix>();
  const reverted = new Map<string, RevertedMod>();
  const result = (unresolved: UnresolvedConflict[]): SettledPack => ({
    fixes: [...fixes.values()],
    reverted: [...reverted.values()],
    unresolved,
  });

  for (let round = 1; ; round++) {
    ops.log(`Round ${round}`);
    const { fixes: roundFixes, unresolved } = await ops.resolve(await ops.readMods());
    if (roundFixes.length === 0 && unresolved.length === 0) {
      return result([]);
    }
    if (round > maxRounds) {
      throw new Error(`Mod conflicts remain after ${maxRounds} rounds of fixing and reverting`);
    }

    let changed = false;
    for (const fix of roundFixes) {
      ops.install(fix);
      fixes.set(fix.file, fix);
      reverted.delete(fix.file);
      changed = true;
    }
    for (const conflict of unresolved) {
      const reason = describeConflict(conflict);
      const files = [
        { name: conflict.name, file: conflict.file },
        ...conflict.dependents.map((d) => ({ name: d.name, file: d.file })),
      ];
      for (const { name, file } of files) {
        if (ops.revertToHead(file)) {
          ops.log(`Reverted ${name}: ${reason}`);
          fixes.delete(file);
          if (!reverted.has(file)) {
            reverted.set(file, { name, file, reason });
          }
          changed = true;
        }
      }
    }

    if (!changed) {
      return result(unresolved);
    }
    ops.refresh();
  }
}
