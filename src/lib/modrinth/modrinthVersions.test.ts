import { describe, expect, it } from "vitest";
import { mapModrinthVersion } from "./modrinthVersions.js";

describe("mapModrinthVersion", () => {
  it("maps the real Modrinth API response shape to camelCase", () => {
    // Trimmed from a live GET /v2/project/AANobbMI/version response.
    const raw = {
      id: "KIRFiWG4",
      project_id: "AANobbMI",
      version_number: "mc1.21.1-0.8.12-fabric",
      version_type: "release" as const,
      date_published: "2026-07-06T17:19:52.471697Z",
      game_versions: ["1.21.1"],
      loaders: ["fabric"],
      files: [
        {
          url: "https://cdn.modrinth.com/data/AANobbMI/versions/KIRFiWG4/sodium.jar",
          filename: "sodium.jar",
          primary: true,
          hashes: { sha1: "0123456789abcdef0123456789abcdef01234567" },
        },
      ],
      dependencies: [{ project_id: "P7dR8mSH", version_id: null, dependency_type: "required" as const }],
    };
    expect(mapModrinthVersion(raw)).toEqual({
      id: "KIRFiWG4",
      projectId: "AANobbMI",
      versionNumber: "mc1.21.1-0.8.12-fabric",
      versionType: "release",
      datePublished: "2026-07-06T17:19:52.471697Z",
      gameVersions: ["1.21.1"],
      loaders: ["fabric"],
      files: [
        {
          url: "https://cdn.modrinth.com/data/AANobbMI/versions/KIRFiWG4/sodium.jar",
          filename: "sodium.jar",
          primary: true,
          sha1: "0123456789abcdef0123456789abcdef01234567",
        },
      ],
      dependencies: [{ projectId: "P7dR8mSH", versionId: null, dependencyType: "required" }],
    });
  });
});
