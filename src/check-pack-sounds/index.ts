import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as core from "@actions/core";
import { listPackSoundReferences } from "../lib/pack/soundReferences.js";

async function run(): Promise<void> {
  const packDirectory = core.getInput("pack-directory", { required: true });
  const assetsDirectory = join(packDirectory, "assets");
  const namespaces = existsSync(assetsDirectory)
    ? readdirSync(assetsDirectory, { withFileTypes: true }).filter((entry) => entry.isDirectory())
    : [];

  let checked = 0;
  let missing = 0;
  for (const { name: namespace } of namespaces) {
    const soundsPath = join(assetsDirectory, namespace, "sounds.json");
    if (!existsSync(soundsPath)) {
      continue;
    }
    const sounds = JSON.parse(readFileSync(soundsPath, "utf8"));
    for (const reference of listPackSoundReferences(sounds)) {
      checked++;
      if (!existsSync(join(packDirectory, reference.path))) {
        missing++;
        core.error(`Sound "${reference.name}" in event "${reference.event}" has no file at ${reference.path}`, {
          file: soundsPath,
        });
      }
    }
  }

  core.info(`Checked ${checked} sound file reference(s)`);
  if (missing > 0) {
    core.setFailed(`${missing} sound file(s) are missing from the pack`);
  }
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
