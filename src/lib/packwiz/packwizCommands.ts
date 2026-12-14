import { spawnSync } from "node:child_process";
import * as core from "@actions/core";

function runPackwiz(args: string[], cwd: string): void {
  core.info(`Running: packwiz ${args.join(" ")}`);
  const result = spawnSync("packwiz", args, { cwd, stdio: "inherit" });
  if (result.error) {
    throw new Error(`Failed to run packwiz: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`packwiz ${args.join(" ")} exited with code ${result.status}`);
  }
}

export function installModrinthVersion(projectId: string, versionId: string, cwd: string): void {
  // A positional project and --version-id together are rejected by packwiz, so the project must go in --project-id.
  runPackwiz(["modrinth", "add", "--project-id", projectId, "--version-id", versionId, "--yes"], cwd);
}

export function refreshPack(cwd: string): void {
  runPackwiz(["refresh"], cwd);
}
