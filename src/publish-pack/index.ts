import { readFileSync } from "node:fs";
import { basename } from "node:path";
import * as core from "@actions/core";
import {
  fetchGameVersions,
  fetchGameVersionTypes,
  resolveLoaderVersionIds,
  resolveMinecraftVersionIds,
  uploadFile,
} from "../lib/curseforge/curseforge.js";
import {
  createVersion,
  deleteVersion,
  getAuthenticatedUsername,
  getProject,
  listGameVersionTags,
  listOwnProjectVersions,
  type ModrinthClient,
  modifyVersion,
  modrinthVersionUrl,
} from "../lib/modrinth/modrinthPublish.js";
import { fetchVersionManifest } from "../lib/mojang/mojang.js";
import { describeVersionRange, resolveGameVersions } from "../lib/pack/gameVersions.js";
import { parseProjectConfig } from "../lib/pack/projectConfig.js";
import { resolveUserAgent } from "../lib/userAgent.js";

async function checkModrinthGameVersions(modrinth: ModrinthClient, gameVersions: string[]): Promise<void> {
  const known = new Set(await listGameVersionTags(modrinth));
  const unknown = gameVersions.filter((gameVersion) => !known.has(gameVersion));
  if (unknown.length > 0) {
    throw new Error(`Modrinth doesn't know these game versions: ${unknown.join(", ")}`);
  }
}

async function resolveCurseforgeGameVersions(
  token: string,
  gameVersions: string[],
  loaders: string[],
  userAgent: string,
): Promise<number[]> {
  const types = await fetchGameVersionTypes(token, userAgent);
  const versions = await fetchGameVersions(token, userAgent);
  const minecraft = resolveMinecraftVersionIds(types, versions, gameVersions);
  if (minecraft.missing.length > 0) {
    throw new Error(`CurseForge doesn't have these game versions yet: ${minecraft.missing.join(", ")}`);
  }
  const loader = resolveLoaderVersionIds(types, versions, loaders);
  if (loader.missing.length > 0) {
    throw new Error(`CurseForge doesn't have these loaders: ${loader.missing.join(", ")}`);
  }
  return [...minecraft.ids, ...loader.ids];
}

async function run(): Promise<void> {
  const userAgent = resolveUserAgent("publish-pack");
  const filePath = core.getInput("file", { required: true });
  const version = core.getInput("version", { required: true });
  const gameVersions = resolveGameVersions(await fetchVersionManifest(userAgent), core.getInput("game-versions", { required: true }));
  const changelog = core.getInput("changelog");
  const loaders = core.getInput("loaders", { required: true }).split(/[\s,]+/).filter(Boolean);
  const config = parseProjectConfig(JSON.parse(readFileSync(core.getInput("project-json", { required: true }), "utf8")));
  const modrinthToken = core.getInput("modrinth-token", { required: true });
  const curseforgeToken = core.getInput("curseforge-token", { required: true });
  const dryRun = core.getBooleanInput("dry-run");
  const modrinth: ModrinthClient = { apiBase: core.getInput("modrinth-api-url", { required: true }), token: modrinthToken, userAgent };
  const { ids } = config;

  if (!ids && !dryRun) {
    throw new Error("No project IDs in project.json, so only dry runs are allowed");
  }

  const versionNumber = `v${version}`;
  const displayName = `${config.name} ${versionNumber}`;
  const file = { name: basename(filePath), bytes: readFileSync(filePath) };
  const versionRange = describeVersionRange(gameVersions);
  core.setOutput("display-name", displayName);
  core.setOutput("game-version-range", versionRange);

  if (!ids) {
    core.startGroup("Checking game versions");
    await checkModrinthGameVersions(modrinth, gameVersions);
    await resolveCurseforgeGameVersions(curseforgeToken, gameVersions, loaders, userAgent);
    core.info(`Would publish ${file.name} as "${displayName}" for Minecraft ${gameVersions.join(", ")} on ${loaders.join(", ")}`);
    core.endGroup();
    core.setOutput("icon-url", "");
    core.info("Dry run: nothing was uploaded");
    return;
  }

  core.startGroup("Checking everything before uploading");
  core.info(`Modrinth token belongs to ${await getAuthenticatedUsername(modrinth)}`);
  const project = await getProject(modrinth, ids.modrinth);
  const existing = await listOwnProjectVersions(modrinth, project.id);
  const clash = existing.find((existingVersion) => existingVersion.versionNumber === versionNumber);
  if (clash) {
    throw new Error(`Modrinth already has a version ${versionNumber} (${clash.id}, status ${clash.status})`);
  }
  await checkModrinthGameVersions(modrinth, gameVersions);
  const curseforgeVersionIds = await resolveCurseforgeGameVersions(curseforgeToken, gameVersions, loaders, userAgent);
  core.info(`Publishing ${file.name} as "${displayName}" for Minecraft ${gameVersions.join(", ")} on ${loaders.join(", ")}`);
  core.endGroup();

  core.setOutput("icon-url", project.iconUrl ?? "");

  if (dryRun) {
    core.info("Dry run: nothing was uploaded");
    return;
  }

  const modrinthVersionId = await createVersion(
    modrinth,
    {
      projectId: project.id,
      name: displayName,
      versionNumber,
      changelog,
      gameVersions,
      loaders,
      versionType: "release",
      status: "draft",
    },
    file,
  );
  core.info(`Created Modrinth draft ${modrinthVersionId}`);

  let curseforgeFileId: number;
  try {
    curseforgeFileId = await uploadFile(
      ids.curseforge,
      file,
      { changelog, changelogType: "markdown", displayName, gameVersions: curseforgeVersionIds, releaseType: "release" },
      curseforgeToken,
      userAgent,
    );
  } catch (error) {
    core.error("CurseForge upload failed, deleting the Modrinth draft");
    await deleteVersion(modrinth, modrinthVersionId).catch((deleteError: unknown) => {
      core.error(`Could not delete Modrinth draft ${modrinthVersionId}, remove it by hand: ${String(deleteError)}`);
    });
    throw error;
  }
  core.info(`Uploaded CurseForge file ${curseforgeFileId}`);

  try {
    await modifyVersion(modrinth, modrinthVersionId, { status: "listed" });
  } catch (error) {
    core.error(
      `CurseForge file ${curseforgeFileId} is uploaded, but Modrinth version ${modrinthVersionId} is still a draft. List it by hand.`,
    );
    throw error;
  }

  const url = modrinthVersionUrl(project, modrinthVersionId);
  core.info(`Listed Modrinth version ${url}`);
  core.setOutput("modrinth-version-id", modrinthVersionId);
  core.setOutput("modrinth-version-url", url);
  core.setOutput("curseforge-file-id", String(curseforgeFileId));
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
