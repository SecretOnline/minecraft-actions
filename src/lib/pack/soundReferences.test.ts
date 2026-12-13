import { describe, expect, it } from "vitest";
import { listPackSoundReferences, soundFilePath } from "./soundReferences.js";

describe("soundFilePath", () => {
  it("uses the namespace in the sound name", () => {
    expect(soundFilePath("my_pack:silence")).toBe("assets/my_pack/sounds/silence.ogg");
  });

  it("treats a name without a namespace as minecraft", () => {
    expect(soundFilePath("music/track")).toBe("assets/minecraft/sounds/music/track.ogg");
  });
});

describe("listPackSoundReferences", () => {
  it("lists sounds outside the minecraft namespace", () => {
    const sounds = {
      "entity.happy_ghast.ambient": { replace: true, sounds: [{ name: "my_pack:silence" }] },
      "entity.ghastling.ambient": { sounds: ["my_pack:other"] },
    };
    expect(listPackSoundReferences(sounds)).toEqual([
      { event: "entity.happy_ghast.ambient", name: "my_pack:silence", path: "assets/my_pack/sounds/silence.ogg" },
      { event: "entity.ghastling.ambient", name: "my_pack:other", path: "assets/my_pack/sounds/other.ogg" },
    ]);
  });

  it("skips vanilla sounds and event references", () => {
    const sounds = {
      "music.game": {
        sounds: [{ name: "music/game/calm1", stream: true }, { name: "music.creative", type: "event" }, "minecraft:music/game/hal1"],
      },
    };
    expect(listPackSoundReferences(sounds)).toEqual([]);
  });
});
