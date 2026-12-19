import { readFileSync } from "node:fs";
import * as core from "@actions/core";
import {
  fetchGameVersions,
  fetchGameVersionTypes,
  listProjectFiles,
  resolveLoaderVersionIds,
  resolveMinecraftVersionIds,
  updateFileGameVersions,
} from "../lib/curseforge/curseforge.js";
import { fetchVersionManifest } from "../lib/mojang/mojang.js";
import { MODRINTH_API_BASE, modifyVersion } from "../lib/modrinth/modrinthPublish.js";
import { listProjectVersions } from "../lib/modrinth/modrinthVersions.js";
import { findNewReleases } from "../lib/pack/gameVersions.js";
import { parseProjectConfig } from "../lib/pack/projectConfig.js";
import { resolveUserAgent } from "../lib/userAgent.js";

function sameVersions(a: string[], b: string[]): boolean {
  const normalise = (list: string[]) => [...new Set(list.map((version) => version.toLowerCase()))].sort().join(",");
  return normalise(a) === normalise(b);
}

async function run(): Promise<void> {
  const userAgent = resolveUserAgent("update-pack-game-versions");
  const { ids } = parseProjectConfig(JSON.parse(readFileSync(core.getInput("project-json", { required: true }), "utf8")));
  if (!ids) {
    core.notice("No project IDs in project.json, skipping");
    core.setOutput("added-versions", "[]");
    return;
  }
  const modrinthToken = core.getInput("modrinth-token");
  const curseforgeToken = core.getInput("curseforge-token");
  const dryRun = core.getBooleanInput("dry-run");
  if (!dryRun && (!modrinthToken || !curseforgeToken)) {
    throw new Error("modrinth-token and curseforge-token are required unless dry-run is set");
  }

  const latest = (await listProjectVersions(ids.modrinth, {}, userAgent)).find((version) => version.versionType === "release");
  if (!latest) {
    throw new Error(`Modrinth project ${ids.modrinth} has no release versions`);
  }
  const primaryFile = latest.files.find((file) => file.primary) ?? latest.files[0];
  core.info(`Latest Modrinth release is ${latest.versionNumber} (${primaryFile?.filename}) for ${latest.gameVersions.join(", ")}`);

  const newReleases = findNewReleases(await fetchVersionManifest(userAgent), latest.gameVersions);
  const gameVersions = [...latest.gameVersions, ...newReleases];

  const curseforgeFile = (await listProjectFiles(ids.curseforge, userAgent)).find(
    (file) => file.fileName === primaryFile?.filename,
  );
  if (!curseforgeFile) {
    throw new Error(
      `No approved CurseForge file named ${primaryFile?.filename} in project ${ids.curseforge}. It may still be in review.`,
    );
  }
  const curseforgeLoaders = latest.loaders.filter((loader) => loader.toLowerCase() !== "minecraft");
  const curseforgeNeedsUpdate = !sameVersions(curseforgeFile.gameVersions, [...gameVersions, ...curseforgeLoaders]);
  core.info(`CurseForge file ${curseforgeFile.id} is listed for ${curseforgeFile.gameVersions.join(", ")}`);

  core.setOutput("added-versions", JSON.stringify(newReleases));
  core.setOutput("modrinth-version-id", latest.id);
  core.setOutput("curseforge-file-id", String(curseforgeFile.id));

  if (newReleases.length === 0 && !curseforgeNeedsUpdate) {
    core.info("Modrinth and CurseForge are already up to date");
    return;
  }
  core.info(`Game versions should be: ${gameVersions.join(", ")}`);

  let curseforgeIds: number[] | undefined;
  if (curseforgeToken) {
    const types = await fetchGameVersionTypes(curseforgeToken, userAgent);
    const versions = await fetchGameVersions(curseforgeToken, userAgent);
    const minecraft = resolveMinecraftVersionIds(types, versions, gameVersions);
    if (minecraft.missing.length > 0) {
      throw new Error(`CurseForge doesn't have these game versions yet: ${minecraft.missing.join(", ")}`);
    }
    const loaders = resolveLoaderVersionIds(types, versions, curseforgeLoaders);
    if (loaders.missing.length > 0) {
      throw new Error(`CurseForge doesn't have these loaders: ${loaders.missing.join(", ")}`);
    }
    curseforgeIds = [...minecraft.ids, ...loaders.ids];
  } else {
    core.warning("No curseforge-token given, so CurseForge game version IDs weren't checked");
  }

  if (dryRun) {
    core.info(`Dry run: would add ${newReleases.join(", ") || "nothing"} on Modrinth and ${curseforgeNeedsUpdate ? "update" : "leave"} CurseForge`);
    return;
  }

  if (newReleases.length > 0) {
    await modifyVersion({ apiBase: MODRINTH_API_BASE, token: modrinthToken, userAgent }, latest.id, { game_versions: gameVersions });
    core.info(`Added ${newReleases.join(", ")} to Modrinth version ${latest.versionNumber}`);
  }
  if (curseforgeNeedsUpdate && curseforgeIds) {
    await updateFileGameVersions(ids.curseforge, curseforgeFile.id, curseforgeIds, curseforgeToken, userAgent);
    core.info(`Set CurseForge file ${curseforgeFile.id} to ${gameVersions.join(", ")}`);
  }
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
