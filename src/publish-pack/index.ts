import { readFileSync } from "node:fs";
import { basename } from "node:path";
import * as core from "@actions/core";
import {
  fetchGameVersions,
  fetchGameVersionTypes,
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

async function run(): Promise<void> {
  const userAgent = resolveUserAgent("publish-pack");
  const filePath = core.getInput("file", { required: true });
  const version = core.getInput("version", { required: true });
  const gameVersions = resolveGameVersions(await fetchVersionManifest(userAgent), core.getInput("game-versions", { required: true }));
  const changelog = core.getInput("changelog");
  const config = parseProjectConfig(JSON.parse(readFileSync(core.getInput("project-json", { required: true }), "utf8")));
  const modrinthToken = core.getInput("modrinth-token", { required: true });
  const curseforgeToken = core.getInput("curseforge-token", { required: true });
  const dryRun = core.getBooleanInput("dry-run");
  const modrinth: ModrinthClient = { apiBase: core.getInput("modrinth-api-url", { required: true }), token: modrinthToken, userAgent };

  const versionNumber = `v${version}`;
  const displayName = `${config.name} ${versionNumber}`;
  const file = { name: basename(filePath), bytes: readFileSync(filePath) };
  const versionRange = describeVersionRange(gameVersions);

  core.startGroup("Checking everything before uploading");
  core.info(`Modrinth token belongs to ${await getAuthenticatedUsername(modrinth)}`);
  const project = await getProject(modrinth, config.modrinthId);
  const existing = await listOwnProjectVersions(modrinth, project.id);
  const clash = existing.find((existingVersion) => existingVersion.versionNumber === versionNumber);
  if (clash) {
    throw new Error(`Modrinth already has a version ${versionNumber} (${clash.id}, status ${clash.status})`);
  }
  const knownModrinthVersions = new Set(await listGameVersionTags(modrinth));
  const unknownOnModrinth = gameVersions.filter((gameVersion) => !knownModrinthVersions.has(gameVersion));
  if (unknownOnModrinth.length > 0) {
    throw new Error(`Modrinth doesn't know these game versions: ${unknownOnModrinth.join(", ")}`);
  }
  const curseforgeVersions = resolveMinecraftVersionIds(
    await fetchGameVersionTypes(curseforgeToken, userAgent),
    await fetchGameVersions(curseforgeToken, userAgent),
    gameVersions,
  );
  if (curseforgeVersions.missing.length > 0) {
    throw new Error(`CurseForge doesn't have these game versions yet: ${curseforgeVersions.missing.join(", ")}`);
  }
  core.info(`Publishing ${file.name} as "${displayName}" for Minecraft ${gameVersions.join(", ")}`);
  core.endGroup();

  core.setOutput("display-name", displayName);
  core.setOutput("game-version-range", versionRange);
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
      loaders: ["minecraft"],
      versionType: "release",
      status: "draft",
    },
    file,
  );
  core.info(`Created Modrinth draft ${modrinthVersionId}`);

  let curseforgeFileId: number;
  try {
    curseforgeFileId = await uploadFile(
      config.curseforgeId,
      file,
      { changelog, changelogType: "markdown", displayName, gameVersions: curseforgeVersions.ids, releaseType: "release" },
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
