import { copyFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import * as core from "@actions/core";
import { downloadToFile, verifySha1 } from "../lib/download.js";
import { primaryFile, resolveRequiredVersions } from "../lib/modrinth/modrinthDependencies.js";
import { getVersion, listProjectVersions } from "../lib/modrinth/modrinthVersions.js";
import { resolveUserAgent } from "../lib/userAgent.js";

async function run(): Promise<void> {
  const userAgent = resolveUserAgent("install-modrinth-mods");
  const mods = core.getMultilineInput("mods", { required: true });
  const minecraftVersion = core.getInput("minecraft-version", { required: true });
  const loader = core.getInput("loader", { required: true });
  const allowPreRelease = core.getBooleanInput("allow-pre-release");
  const directories = core.getMultilineInput("directories");
  if (directories.length === 0) {
    throw new Error("directories must list at least one directory");
  }

  const versions = await resolveRequiredVersions(mods, {
    latest: async (projectId) => {
      const candidates = await listProjectVersions(
        projectId,
        { gameVersions: [minecraftVersion], loaders: [loader] },
        userAgent,
      );
      const match = allowPreRelease ? candidates[0] : candidates.find((v) => v.versionType === "release");
      if (!match) {
        const kind = allowPreRelease ? "version" : "release";
        throw new Error(`No ${loader} ${kind} of ${projectId} for Minecraft ${minecraftVersion}`);
      }
      return match;
    },
    version: (versionId) => getVersion(versionId, userAgent),
  });

  for (const directory of directories) {
    mkdirSync(directory, { recursive: true });
  }

  const [firstDirectory, ...otherDirectories] = directories as [string, ...string[]];
  const installed: string[] = [];
  for (const version of versions) {
    const file = primaryFile(version);
    const filename = basename(file.filename);
    const destination = join(firstDirectory, filename);
    const bytes = await downloadToFile(file.url, userAgent, destination);
    verifySha1(bytes, file.sha1, filename);
    for (const directory of otherDirectories) {
      copyFileSync(destination, join(directory, filename));
    }
    core.info(`Installed ${filename} (${version.projectId} ${version.versionNumber}, ${version.versionType})`);
    installed.push(filename);
  }

  core.setOutput("files", JSON.stringify(installed));
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
