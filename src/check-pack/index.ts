import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import * as core from "@actions/core";
import { validatePackMcmeta } from "../lib/pack/packMcmeta.js";

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

async function run(): Promise<void> {
  const packDirectory = core.getInput("pack-directory", { required: true });
  const errors: { file: string; message: string }[] = [];

  const jsonFiles = listFiles(packDirectory).filter((file) => file.endsWith(".json") || file.endsWith(".mcmeta"));
  const parsed = new Map<string, unknown>();
  for (const file of jsonFiles) {
    try {
      parsed.set(file, JSON.parse(readFileSync(file, "utf8")));
    } catch (error) {
      errors.push({ file, message: `Invalid JSON: ${error instanceof Error ? error.message : String(error)}` });
    }
  }

  const mcmetaPath = join(packDirectory, "pack.mcmeta");
  if (!jsonFiles.includes(mcmetaPath)) {
    errors.push({ file: mcmetaPath, message: "pack.mcmeta not found" });
  } else if (parsed.has(mcmetaPath)) {
    for (const message of validatePackMcmeta(parsed.get(mcmetaPath))) {
      errors.push({ file: mcmetaPath, message });
    }
  }

  for (const { file, message } of errors) {
    core.error(message, { file });
  }
  core.info(`Checked ${jsonFiles.length} JSON files in ${relative(".", packDirectory) || "."}`);
  if (errors.length > 0) {
    core.setFailed(`Found ${errors.length} problem(s) in the pack`);
  }
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
