import * as core from "@actions/core";
import { resolveToolchainVersions } from "../lib/toolchainVersions.js";
import { resolveUserAgent } from "../lib/userAgent.js";

async function run(): Promise<void> {
  const userAgent = resolveUserAgent("get-update-versions");
  const versions = await resolveToolchainVersions(core.getInput("minecraft-version"), userAgent);

  core.setOutput("minecraft-version", versions.minecraftVersion);
  core.setOutput("java-version", versions.javaVersion);
  core.setOutput("numeric-version", versions.numericVersion);
  core.setOutput("fabric-loader-version", versions.fabricLoaderVersion);
  core.setOutput("fabric-api-version", versions.fabricApiVersion);
  core.setOutput("neoforge-version", versions.neoforgeVersion);
  core.setOutput("neoform-version", versions.neoformVersion);
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
