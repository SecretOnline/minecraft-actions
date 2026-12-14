import type { ModrinthVersionType } from "../modrinth/modrinthVersions.js";
import { compareFabricVersions, fabricVersionSatisfies, parseFabricVersion } from "../version/fabricVersion.js";
import type { FabricModInfo } from "./fabric.js";

export interface InstalledFabricMod {
  name: string;
  file: string;
  projectId: string;
  versionId: string;
  info: FabricModInfo;
}

export interface CandidateVersion {
  id: string;
  versionType: ModrinthVersionType;
  fileUrl: string;
}

export interface ConflictResolverSources {
  /** Must be ordered newest first. */
  listCandidates(projectId: string): Promise<CandidateVersion[]>;
  readModInfo(url: string): Promise<FabricModInfo | undefined>;
  log(message: string): void;
}

export interface ConflictResolverOptions {
  maxVersionsToSearch: number;
  environment?: Record<string, string>;
}

export interface ConflictFix {
  platform: "modrinth";
  mod: string;
  version: string;
  name: string;
  file: string;
}

export type Relation = "depends" | "breaks";

export interface DependentRequirement {
  name: string;
  file: string;
  relation: Relation;
  range: string;
}

export interface UnresolvedConflict {
  name: string;
  file: string;
  mod: string;
  installedVersion: string;
  dependents: DependentRequirement[];
}

export interface ConflictResolution {
  fixes: ConflictFix[];
  unresolved: UnresolvedConflict[];
}

interface Requirement {
  dependent: InstalledFabricMod;
  relation: Relation;
  range: string[];
}

interface Choice {
  fix: ConflictFix;
  info: FabricModInfo;
  failing: Requirement[];
}

type VersionOf = (mod: InstalledFabricMod) => string;

const RELEASE_RANK: Record<ModrinthVersionType, number> = { release: 0, beta: 1, alpha: 2 };

function describeRange(range: string[]): string {
  return range.join(" || ");
}

function meets(version: string, relation: Relation, range: string[]): boolean {
  const matches = fabricVersionSatisfies(version, range);
  return relation === "depends" ? matches === true : matches === false;
}

function relationsOf(info: FabricModInfo): [Relation, string, string[]][] {
  return [
    ...Object.entries(info.depends).map(([id, range]): [Relation, string, string[]] => ["depends", id, range]),
    ...Object.entries(info.breaks).map(([id, range]): [Relation, string, string[]] => ["breaks", id, range]),
  ];
}

function indexMods(mods: InstalledFabricMod[], log: (message: string) => void): Map<string, InstalledFabricMod> {
  const byId = new Map<string, InstalledFabricMod>();
  for (const mod of mods) {
    const existing = byId.get(mod.info.id);
    if (existing) {
      log(`${mod.name} and ${existing.name} both have the mod id ${mod.info.id}; only ${existing.name} is checked`);
      continue;
    }
    byId.set(mod.info.id, mod);
  }
  for (const mod of new Set(byId.values())) {
    for (const provided of mod.info.provides) {
      if (!byId.has(provided)) {
        byId.set(provided, mod);
      }
    }
  }
  return byId;
}

function collectRequirements(
  byId: Map<string, InstalledFabricMod>,
  log: (message: string) => void,
): Map<InstalledFabricMod, Requirement[]> {
  const requirements = new Map<InstalledFabricMod, Requirement[]>();
  for (const dependent of new Set(byId.values())) {
    for (const [relation, dependencyId, range] of relationsOf(dependent.info)) {
      const target = byId.get(dependencyId);
      if (!target || target === dependent) {
        continue;
      }
      if (fabricVersionSatisfies(target.info.version, range) === undefined) {
        log(`Skipping ${dependent.name}'s ${relation} on ${target.name}: Fabric can't parse "${describeRange(range)}"`);
        continue;
      }
      const list = requirements.get(target) ?? [];
      list.push({ dependent, relation, range });
      requirements.set(target, list);
    }
  }
  return requirements;
}

function ownRequirementsMet(
  candidate: FabricModInfo,
  self: InstalledFabricMod,
  byId: Map<string, InstalledFabricMod>,
  environment: Record<string, string>,
  versionOf: VersionOf,
): boolean {
  return relationsOf(candidate).every(([relation, dependencyId, range]) => {
    let version: string;
    if (Object.hasOwn(environment, dependencyId)) {
      version = environment[dependencyId];
    } else {
      const dependency = byId.get(dependencyId);
      if (!dependency || dependency === self) {
        return true;
      }
      version = versionOf(dependency);
    }
    const matches = fabricVersionSatisfies(version, range);
    return matches === undefined || meets(version, relation, range);
  });
}

function installedRank(candidates: CandidateVersion[], target: InstalledFabricMod): number {
  const listed = candidates.find((c) => c.id === target.versionId)?.versionType;
  if (listed) {
    return RELEASE_RANK[listed];
  }
  const parsed = parseFabricVersion(target.info.version);
  if (parsed.kind !== "semantic" || parsed.prerelease === undefined) {
    return RELEASE_RANK.release;
  }
  if (/^(alpha|a)(\b|\d)/i.test(parsed.prerelease)) {
    return RELEASE_RANK.alpha;
  }
  if (/^(beta|b|rc|pre)(\b|\d)/i.test(parsed.prerelease)) {
    return RELEASE_RANK.beta;
  }
  return RELEASE_RANK.release;
}

function toUnresolved(target: InstalledFabricMod, failing: Requirement[]): UnresolvedConflict {
  return {
    name: target.name,
    file: target.file,
    mod: target.projectId,
    installedVersion: target.info.version,
    dependents: failing.map((req) => ({
      name: req.dependent.name,
      file: req.dependent.file,
      relation: req.relation,
      range: describeRange(req.range),
    })),
  };
}

async function findBestCandidate(
  target: InstalledFabricMod,
  reqs: Requirement[],
  sources: ConflictResolverSources,
  byId: Map<string, InstalledFabricMod>,
  options: ConflictResolverOptions,
): Promise<{ candidate: CandidateVersion; info: FabricModInfo } | undefined> {
  const all = await sources.listCandidates(target.projectId);
  const rank = installedRank(all, target);
  const window = all.filter((c) => RELEASE_RANK[c.versionType] <= rank).slice(0, options.maxVersionsToSearch);
  const environment = options.environment ?? {};

  let best: { candidate: CandidateVersion; info: FabricModInfo } | undefined;
  for (const candidate of window) {
    if (candidate.id === target.versionId) {
      continue;
    }
    const info = await sources.readModInfo(candidate.fileUrl);
    if (!info || info.id !== target.info.id) {
      continue;
    }
    if (!reqs.every((req) => meets(info.version, req.relation, req.range))) {
      continue;
    }
    if (!ownRequirementsMet(info, target, byId, environment, (mod) => mod.info.version)) {
      sources.log(`Rejected ${target.name} ${info.version}: its own requirements aren't met`);
      continue;
    }
    if (!best || compareFabricVersions(parseFabricVersion(info.version), parseFabricVersion(best.info.version)) > 0) {
      best = { candidate, info };
    }
  }
  return best;
}

export async function resolveFabricConflicts(
  mods: InstalledFabricMod[],
  sources: ConflictResolverSources,
  options: ConflictResolverOptions,
): Promise<ConflictResolution> {
  const byId = indexMods(mods, sources.log);
  const requirements = collectRequirements(byId, sources.log);
  const environment = options.environment ?? {};

  const chosen = new Map<InstalledFabricMod, Choice>();
  const unresolved: UnresolvedConflict[] = [];

  for (const [target, reqs] of requirements) {
    const failing = reqs.filter((req) => !meets(target.info.version, req.relation, req.range));
    if (failing.length === 0) {
      continue;
    }
    sources.log(
      `${target.name} (${target.info.version}) does not satisfy: ${failing.map((r) => `${r.dependent.name} ${r.relation} ${describeRange(r.range)}`).join(", ")}`,
    );

    const best = await findBestCandidate(target, reqs, sources, byId, options);
    if (best) {
      sources.log(`Found compatible version ${best.info.version} (${best.candidate.id}) for ${target.name}`);
      chosen.set(target, {
        fix: {
          platform: "modrinth",
          mod: target.projectId,
          version: best.candidate.id,
          name: target.name,
          file: target.file,
        },
        info: best.info,
        failing,
      });
    } else {
      unresolved.push(toUnresolved(target, failing));
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    const versionOf: VersionOf = (mod) => chosen.get(mod)?.info.version ?? mod.info.version;
    for (const [target, choice] of chosen) {
      if (!ownRequirementsMet(choice.info, target, byId, environment, versionOf)) {
        sources.log(`Dropped ${target.name} ${choice.info.version}: its requirements conflict with another fix`);
        chosen.delete(target);
        unresolved.push(toUnresolved(target, choice.failing));
        changed = true;
        break;
      }
    }
  }

  return { fixes: [...chosen.values()].map((choice) => choice.fix), unresolved };
}
