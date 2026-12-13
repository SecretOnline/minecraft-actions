import { describe, expect, it } from "vitest";
import { buildWebhookPayload } from "./discord.js";

describe("buildWebhookPayload", () => {
  it("matches the mod-publish-plugin MODERN/BUTTON layout used by the mod releases", () => {
    const payload = buildWebhookPayload({
      username: "Tiny Flowers",
      avatarUrl: "https://cdn.modrinth.com/icon.png",
      message: "Tiny Flowers v1.0.0 for Minecraft 26.4 has been released!",
      color: "#44983f",
      thumbnailUrl: "https://cdn.modrinth.com/thumb.webp",
      buttons: [
        { label: "Fabric", url: "https://modrinth.com/mod/S0Lqneqb/version/a" },
        { label: "NeoForge", url: "https://modrinth.com/mod/S0Lqneqb/version/b" },
      ],
    });
    expect(payload).toEqual({
      username: "Tiny Flowers",
      avatar_url: "https://cdn.modrinth.com/icon.png",
      embeds: [
        {
          description: "Tiny Flowers v1.0.0 for Minecraft 26.4 has been released!",
          color: 4495423,
          thumbnail: { url: "https://cdn.modrinth.com/thumb.webp" },
        },
      ],
      components: [
        {
          type: 1,
          components: [
            { type: 2, style: 5, label: "Fabric", url: "https://modrinth.com/mod/S0Lqneqb/version/a" },
            { type: 2, style: 5, label: "NeoForge", url: "https://modrinth.com/mod/S0Lqneqb/version/b" },
          ],
        },
      ],
    });
  });

  it("leaves out optional fields that aren't set", () => {
    expect(buildWebhookPayload({ username: "Pack", message: "Hi", buttons: [] })).toEqual({
      username: "Pack",
      embeds: [{ description: "Hi" }],
    });
  });

  it("splits more than five buttons across rows", () => {
    const buttons = Array.from({ length: 6 }, (_, i) => ({ label: `${i}`, url: `https://example.com/${i}` }));
    const rows = buildWebhookPayload({ username: "Pack", message: "Hi", buttons }).components as { components: unknown[] }[];
    expect(rows.map((row) => row.components.length)).toEqual([5, 1]);
  });

  it("rejects colours that aren't #RRGGBB", () => {
    expect(() => buildWebhookPayload({ username: "Pack", message: "Hi", color: "green", buttons: [] })).toThrow(/RRGGBB/);
  });
});
