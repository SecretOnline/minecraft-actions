import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as core from "@actions/core";
import * as tc from "@actions/tool-cache";
import { parse as parseToml } from "smol-toml";
import { tryRestoreCache, trySaveCache } from "../lib/cache.js";
import { downloadToFile } from "../lib/download.js";
import { type FabricModInfo, parseFabricModJson } from "../lib/loaders/fabric.js";
import { describeConflict, settleFabricConflicts } from "../lib/loaders/fabricConflictRounds.js";
import { type CandidateVersion, type InstalledFabricMod, resolveFabricConflicts } from "../lib/loaders/fabricConflicts.js";
import { FabricModInfoCache } from "../lib/loaders/fabricModInfoCache.js";
import { listProjectVersions } from "../lib/modrinth/modrinthVersions.js";
import { installModrinthVersion, refreshPack } from "../lib/packwiz/packwizCommands.js";
import { parsePackwizModToml } from "../lib/packwiz/packwizToml.js";
import { resolveUserAgent } from "../lib/userAgent.js";

async function readFabricModInfoFromJar(url: string, userAgent: string): Promise<FabricModInfo | undefined> {
  const tempDir = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), "packwiz-fix-fabric-conflicts-"));
  try {
    const jarPath = join(tempDir, "mod.jar");
    await downloadToFile(url, userAgent, jarPath);
    const extractDir = await tc.extractZip(jarPath, join(tempDir, "extracted"));
    let content: string;
    try {
      content = readFileSync(join(extractDir, "fabric.mod.json"), "utf8");
    } catch {
      return undefined;
    }
    try {
      return parseFabricModJson(content);
    } catch (error) {
      core.warning(`Skipping ${url}: can't read its fabric.mod.json (${error instanceof Error ? error.message : String(error)})`);
      return undefined;
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function readLoaderEnvironment(workingDirectory: string): Record<string, string> {
  const packToml = join(workingDirectory, "pack.toml");
  if (!existsSync(packToml)) {
    return {};
  }
  const parsed = parseToml(readFileSync(packToml, "utf8")) as { versions?: { fabric?: unknown } };
  const fabric = parsed.versions?.fabric;
  return typeof fabric === "string" ? { fabricloader: fabric } : {};
}

async function run(): Promise<void> {
  const workingDirectory = core.getInput("working-directory") || ".";
  const minecraftVersion = core.getInput("minecraft-version", { required: true });
  const loader = core.getInput("loader", { required: true });
  const maxVersionsToSearch = Number(core.getInput("max-versions-to-search") || "10");
  const userAgent = resolveUserAgent("packwiz-fix-fabric-conflicts");

  const cacheDir = join(process.env.RUNNER_TEMP || tmpdir(), "packwiz-fix-fabric-conflicts-cache");
  const cachePath = join(cacheDir, "mod-info.json");
  const cacheKeyPrefix = `packwiz-fix-fabric-conflicts-v1-${createHash("sha256").update(resolve(workingDirectory)).digest("hex").slice(0, 12)}-`;

  core.startGroup("Restoring fabric.mod.json cache");
  await tryRestoreCache([cacheDir], `${cacheKeyPrefix}restore`, [cacheKeyPrefix]);
  const modInfoCache = new FabricModInfoCache(cachePath);
  core.endGroup();

  try {
    await checkConflicts(workingDirectory, minecraftVersion, loader, maxVersionsToSearch, userAgent, modInfoCache);
  } finally {
    if (modInfoCache.changed()) {
      core.startGroup("Saving fabric.mod.json cache");
      try {
        modInfoCache.write();
        await trySaveCache([cacheDir], `${cacheKeyPrefix}${modInfoCache.contentKey()}`);
      } catch (error) {
        core.warning(`Could not save the fabric.mod.json cache: ${error instanceof Error ? error.message : String(error)}`);
      }
      core.endGroup();
    }
  }
}

const MAX_ROUNDS = 10;

function git(args: string[]): { status: number | null; stdout: string } {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.error) {
    throw new Error(`Failed to run git: ${result.error.message}`);
  }
  return { status: result.status, stdout: result.stdout };
}

function revertToHead(file: string): boolean {
  const inHead = git(["ls-tree", "--name-only", "HEAD", "--", file]).stdout.trim() !== "";
  if (!inHead) {
    if (!existsSync(file)) {
      return false;
    }
    rmSync(file);
    return true;
  }
  if (git(["diff", "--quiet", "HEAD", "--", file]).status === 0) {
    return false;
  }
  const checkout = git(["checkout", "HEAD", "--", file]);
  if (checkout.status !== 0) {
    throw new Error(`git checkout HEAD -- ${file} exited with code ${checkout.status}`);
  }
  return true;
}

async function readInstalledMods(
  workingDirectory: string,
  readModInfo: (url: string) => Promise<FabricModInfo | undefined>,
): Promise<InstalledFabricMod[]> {
  const modsDir = join(workingDirectory, "mods");
  const tomlFiles = readdirSync(modsDir)
    .filter((name) => name.endsWith(".pw.toml"))
    .sort();

  const mods: InstalledFabricMod[] = [];
  for (const filename of tomlFiles) {
    const file = join(modsDir, filename);
    const entry = parsePackwizModToml(readFileSync(file, "utf8"));
    if (!entry) {
      continue;
    }
    const info = await readModInfo(entry.url);
    if (!info) {
      core.info(`Skipping ${entry.name} (not a Fabric mod)`);
      continue;
    }
    mods.push({ name: entry.name, file, projectId: entry.trackedId, versionId: entry.trackedVersionId, info });
  }
  core.info(`Read ${mods.length} Fabric mod(s) out of ${tomlFiles.length} toml file(s)`);
  return mods;
}

async function checkConflicts(
  workingDirectory: string,
  minecraftVersion: string,
  loader: string,
  maxVersionsToSearch: number,
  userAgent: string,
  modInfoCache: FabricModInfoCache,
): Promise<void> {
  const readModInfo = (url: string) => modInfoCache.get(url, (u) => readFabricModInfoFromJar(u, userAgent));
  const candidateLists = new Map<string, Promise<CandidateVersion[]>>();
  const listCandidates = (projectId: string): Promise<CandidateVersion[]> => {
    let list = candidateLists.get(projectId);
    if (!list) {
      list = listProjectVersions(projectId, { gameVersions: [minecraftVersion], loaders: [loader] }, userAgent).then(
        (versions) =>
          versions.flatMap((version) => {
            const file = version.files.find((f) => f.primary) ?? version.files[0];
            return file ? [{ id: version.id, versionType: version.versionType, fileUrl: file.url }] : [];
          }),
      );
      candidateLists.set(projectId, list);
    }
    return list;
  };

  core.startGroup("Fixing mod conflicts");
  const { fixes, reverted, unresolved } = await settleFabricConflicts(
    {
      readMods: () => readInstalledMods(workingDirectory, readModInfo),
      resolve: (mods) =>
        resolveFabricConflicts(
          mods,
          { listCandidates, readModInfo, log: (message) => core.info(message) },
          { maxVersionsToSearch, environment: readLoaderEnvironment(workingDirectory) },
        ),
      install: (fix) => installModrinthVersion(fix.mod, fix.version, workingDirectory),
      revertToHead,
      refresh: () => refreshPack(workingDirectory),
      log: (message) => core.info(message),
    },
    MAX_ROUNDS,
  );
  core.endGroup();

  for (const mod of reverted) {
    core.notice(`Reverted ${mod.name} to its version in HEAD: ${mod.reason}`);
  }
  for (const conflict of unresolved) {
    core.warning(`Conflict also present in HEAD, left as-is: ${describeConflict(conflict)}`);
  }

  core.setOutput("has-changes", String(fixes.length > 0 || reverted.length > 0));
  core.setOutput("fixes", JSON.stringify(fixes));
  core.setOutput("reverted", JSON.stringify(reverted));
  core.setOutput("has-unresolved", String(unresolved.length > 0));
  core.setOutput("unresolved", JSON.stringify(unresolved));
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
