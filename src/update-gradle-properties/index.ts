import { readFileSync, writeFileSync } from "node:fs";
import * as core from "@actions/core";
import { parsePropertyAssignments, setGradleProperties } from "../lib/gradleProperties.js";
import { listProjectVersions } from "../lib/modrinth/modrinthVersions.js";
import { resolveToolchainVersions } from "../lib/toolchainVersions.js";
import { resolveUserAgent } from "../lib/userAgent.js";

interface Update {
  name: string;
  property: string;
  version: string;
  "release-type"?: string;
}

async function run(): Promise<void> {
  const userAgent = resolveUserAgent("update-gradle-properties");
  const propertiesPath = core.getInput("gradle-properties") || "gradle.properties";
  const mods = parsePropertyAssignments(core.getInput("mods"));
  const allowPreRelease = core.getBooleanInput("allow-pre-release");

  const toolchain = await resolveToolchainVersions(core.getInput("minecraft-version"), userAgent);

  const updates: Update[] = [
    { name: "Minecraft", property: "minecraft_version", version: toolchain.minecraftVersion },
    { name: "Minecraft version range", property: "minecraft_version_range", version: `[${toolchain.numericVersion},)` },
    { name: "Java", property: "java_version", version: String(toolchain.javaVersion) },
    { name: "NeoForm", property: "neo_form_version", version: toolchain.neoformVersion },
    { name: "NeoForge", property: "neoforge_version", version: toolchain.neoforgeVersion },
    { name: "Fabric Loader", property: "fabric_loader_version", version: toolchain.fabricLoaderVersion },
    { name: "Fabric API", property: "fabric_version", version: toolchain.fabricApiVersion },
  ];

  for (const { property, value: modId } of mods) {
    core.startGroup(`Mod: ${modId}`);
    const versions = await listProjectVersions(modId, { gameVersions: [toolchain.minecraftVersion] }, userAgent);
    const latest = (allowPreRelease ? versions : versions.filter((v) => v.versionType === "release"))[0];
    if (!latest) {
      throw new Error(`Could not find a version of mod ${modId} for Minecraft ${toolchain.minecraftVersion}`);
    }
    core.info(`${modId}: ${latest.versionNumber} (${latest.versionType})`);
    core.endGroup();
    updates.push({ name: modId, property, version: latest.versionNumber, "release-type": latest.versionType });
  }

  const result = setGradleProperties(
    readFileSync(propertiesPath, "utf8"),
    Object.fromEntries(updates.map((u) => [u.property, u.version])),
  );
  writeFileSync(propertiesPath, result.contents);

  for (const property of result.missing) {
    core.warning(`${propertiesPath} has no ${property} property, so it was not updated`);
  }

  const applied = updates.filter((u) => result.updated.includes(u.property));
  core.setOutput("minecraft-version", toolchain.minecraftVersion);
  core.setOutput("java-version", toolchain.javaVersion);
  core.setOutput("updates", JSON.stringify(applied));
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
