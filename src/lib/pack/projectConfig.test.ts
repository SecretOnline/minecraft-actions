import { describe, expect, it } from "vitest";
import { parseProjectConfig } from "./projectConfig.js";

describe("parseProjectConfig", () => {
  it("parses the pack repos' project.json", () => {
    expect(
      parseProjectConfig({ name: "Silence Happy Ghast Ambient", "modrinth-id": "N2ugADk7", "curseforge-id": 1419358, "discord-color": "#a1b2c3" }),
    ).toEqual({ name: "Silence Happy Ghast Ambient", ids: { modrinth: "N2ugADk7", curseforge: 1419358 }, discordColor: "#a1b2c3" });
  });

  it("allows the Discord colour to be left out", () => {
    expect(parseProjectConfig({ name: "x", "modrinth-id": "N2ugADk7", "curseforge-id": 1 }).discordColor).toBeUndefined();
  });

  it.each([
    ["left out", {}],
    ["null", { "modrinth-id": null, "curseforge-id": null }],
    ["empty", { "modrinth-id": "", "curseforge-id": 0 }],
  ])("treats IDs that are %s as an unpublished pack", (_, ids) => {
    expect(parseProjectConfig({ name: "x", ...ids }).ids).toBeUndefined();
  });

  it.each([
    ["only a Modrinth ID", { "modrinth-id": "N2ugADk7" }],
    ["only a CurseForge ID", { "curseforge-id": 1419358 }],
    ["a Modrinth ID and an empty CurseForge ID", { "modrinth-id": "N2ugADk7", "curseforge-id": 0 }],
    ["an empty Modrinth ID and a CurseForge ID", { "modrinth-id": "", "curseforge-id": 1419358 }],
  ])("rejects %s", (_, ids) => {
    expect(() => parseProjectConfig({ name: "x", ...ids })).toThrow(/both/);
  });

  it("rejects a CurseForge ID written as a string", () => {
    expect(() => parseProjectConfig({ name: "x", "modrinth-id": "N2ugADk7", "curseforge-id": "1419358" })).toThrow(/curseforge-id/);
  });

  it("rejects a Modrinth ID that isn't a string", () => {
    expect(() => parseProjectConfig({ name: "x", "modrinth-id": 123, "curseforge-id": 1 })).toThrow(/modrinth-id/);
  });

  it("rejects a Discord colour that isn't #RRGGBB", () => {
    expect(() => parseProjectConfig({ name: "x", "modrinth-id": "N2ugADk7", "curseforge-id": 1, "discord-color": "green" })).toThrow(
      /discord-color/,
    );
  });
});
