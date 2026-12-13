import * as core from "@actions/core";
import { buildWebhookPayload, type DiscordButton, postWebhook } from "../lib/discord.js";
import { resolveUserAgent } from "../lib/userAgent.js";

function parseButtons(input: string): DiscordButton[] {
  return input
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const separator = line.indexOf("=");
      if (separator <= 0) {
        throw new Error(`Button "${line}" must be written as Label=URL`);
      }
      return { label: line.slice(0, separator).trim(), url: line.slice(separator + 1).trim() };
    });
}

async function run(): Promise<void> {
  const payload = buildWebhookPayload({
    username: core.getInput("username", { required: true }),
    avatarUrl: core.getInput("avatar-url") || undefined,
    message: core.getInput("message", { required: true }),
    color: core.getInput("color") || undefined,
    thumbnailUrl: core.getInput("thumbnail-url") || undefined,
    buttons: parseButtons(core.getInput("buttons")),
  });

  if (core.getBooleanInput("dry-run")) {
    core.info(`Dry run: would post ${JSON.stringify(payload, null, 2)}`);
    return;
  }

  await postWebhook(core.getInput("webhook-url", { required: true }), payload, resolveUserAgent("announce-discord"));
  core.info("Posted to Discord");
}

run().catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
