import { describe, expect, it } from "vitest";
import { parseProjectConfig } from "./projectConfig.js";

describe("parseProjectConfig", () => {
  it("parses the pack repos' project.json", () => {
    expect(
      parseProjectConfig({ name: "Silence Happy Ghast Ambient", "modrinth-id": "N2ugADk7", "curseforge-id": 1419358, "discord-color": "#a1b2c3" }),
    ).toEqual({ name: "Silence Happy Ghast Ambient", modrinthId: "N2ugADk7", curseforgeId: 1419358, discordColor: "#a1b2c3" });
  });

  it("allows the Discord colour to be left out", () => {
    expect(parseProjectConfig({ name: "x", "modrinth-id": "N2ugADk7", "curseforge-id": 1 }).discordColor).toBeUndefined();
  });

  it("rejects a CurseForge ID written as a string", () => {
    expect(() => parseProjectConfig({ name: "x", "modrinth-id": "N2ugADk7", "curseforge-id": "1419358" })).toThrow(/curseforge-id/);
  });

  it("rejects a Discord colour that isn't #RRGGBB", () => {
    expect(() => parseProjectConfig({ name: "x", "modrinth-id": "N2ugADk7", "curseforge-id": 1, "discord-color": "green" })).toThrow(
      /discord-color/,
    );
  });
});
