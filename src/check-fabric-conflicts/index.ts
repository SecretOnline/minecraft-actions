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
import { type InstalledFabricMod, resolveFabricConflicts } from "../lib/loaders/fabricConflicts.js";
import { FabricModInfoCache } from "../lib/loaders/fabricModInfoCache.js";
import { listProjectVersions } from "../lib/modrinth/modrinthVersions.js";
import { parsePackwizModToml } from "../lib/packwiz/packwizToml.js";
import { resolveUserAgent } from "../lib/userAgent.js";

async function readFabricModInfoFromJar(url: string, userAgent: string): Promise<FabricModInfo | undefined> {
  const tempDir = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), "check-fabric-conflicts-"));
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
  const userAgent = resolveUserAgent("check-fabric-conflicts");

  const cacheDir = join(process.env.RUNNER_TEMP || tmpdir(), "check-fabric-conflicts-cache");
  const cachePath = join(cacheDir, "mod-info.json");
  const cacheKeyPrefix = `check-fabric-conflicts-v3-${createHash("sha256").update(resolve(workingDirectory)).digest("hex").slice(0, 12)}-`;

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

async function checkConflicts(
  workingDirectory: string,
  minecraftVersion: string,
  loader: string,
  maxVersionsToSearch: number,
  userAgent: string,
  modInfoCache: FabricModInfoCache,
): Promise<void> {
  const readModInfo = (url: string) => modInfoCache.get(url, (u) => readFabricModInfoFromJar(u, userAgent));

  const modsDir = join(workingDirectory, "mods");
  const tomlFiles = readdirSync(modsDir)
    .filter((name) => name.endsWith(".pw.toml"))
    .sort();

  core.startGroup("Reading installed mods");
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
  core.endGroup();

  core.startGroup("Checking declared dependency ranges");
  const { fixes, unresolved } = await resolveFabricConflicts(
    mods,
    {
      listCandidates: async (projectId) => {
        const versions = await listProjectVersions(
          projectId,
          { gameVersions: [minecraftVersion], loaders: [loader] },
          userAgent,
        );
        return versions.flatMap((version) => {
          const file = version.files.find((f) => f.primary) ?? version.files[0];
          return file ? [{ id: version.id, versionType: version.versionType, fileUrl: file.url }] : [];
        });
      },
      readModInfo,
      log: (message) => core.info(message),
    },
    { maxVersionsToSearch, environment: readLoaderEnvironment(workingDirectory) },
  );
  core.endGroup();

  for (const conflict of unresolved) {
    core.warning(
      `No version of ${conflict.name} within the first ${maxVersionsToSearch} Modrinth version(s) satisfies ${conflict.dependents
        .map((d) => `${d.name} (${d.range})`)
        .join(", ")}`,
    );
  }

  core.setOutput("has-fixes", String(fixes.length > 0));
  core.setOutput("fixes", JSON.stringify(fixes));
  core.setOutput("has-unresolved", String(unresolved.length > 0));
  core.setOutput("unresolved", JSON.stringify(unresolved));
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
