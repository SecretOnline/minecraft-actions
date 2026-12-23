# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
The versioning scheme is listed in the README.

<!-- ### Known Issues -->
<!-- ### Added -->
<!-- ### Updated -->
<!-- ### Changed -->
<!-- ### Deprecated -->
<!-- ### Removed -->
<!-- ### Fixed -->
<!-- ### Security -->

## Unreleased - DATE

## v2.10.1 - 2026-12-23

### Fixed

- `publish-pack` no longer calls the Modrinth user endpoint, which needed a token permission the action doesn't otherwise use.

## v2.10.0 - 2026-12-20

### Added

- `install-modrinth-mods` action. Installs Modrinth mods and their required dependencies into one or more directories, checking each file's hash.

### Removed

- `get-latest-mod-version` action. Use `install-modrinth-mods` instead.

## v2.9.0 - 2026-12-19

### Added

- Pack workflows support data-only mods and multiple projects per repo:
  - `pack-build.yml`: `directory`, `file-name`, `check-pack` and `artifact-name` inputs. Sets the mod version in `fabric.mod.json` and `neoforge.mods.toml` (if present).
  - `pack-release.yml`: `directory`, `file-name`, `check-pack`, `loaders` and `tag-prefix` inputs.
  - `pack-update-game-versions.yml`: `directory` input.
- `publish-pack`: `loaders` input.

### Fixed

- `update-pack-game-versions` keeps loaders on CurseForge.

## v2.8.1 - 2026-12-19

### Changed

- `project.json` in pack-based actions can leave out `modrinth-id` and `curseforge-id` for unpublished packs.

## v2.8.0 - 2026-12-14

### Changed

- Renamed `check-fabric-conflicts` to `packwiz-fix-fabric-conflicts`, as it now fixes the pack itself instead of only reporting:
  - Installs the fixes it finds, and reverts mods with no fix (and the mods whose ranges they fail) to their versions in `HEAD`, then runs `packwiz refresh` and checks again until nothing conflicts.
  - Needs `packwiz` on the `PATH` and must run inside the git checkout of the pack.
  - Outputs are now `has-changes`, `fixes`, `reverted`, `has-unresolved` and `unresolved`. `has-fixes` is removed, `fixes` entries gain a `file`, and `unresolved` only lists conflicts that were already in `HEAD`.

### Removed

- `packwiz-install-versions` action. `packwiz-fix-fabric-conflicts` installs its own fixes, so nothing needs it.

### Fixed

- `packwiz-fix-fabric-conflicts`:
  - Also checks `breaks` ranges, so a mod whose version another mod breaks is caught like an unmet `depends`. Each entry in `unresolved[].dependents` has a `relation` of `depends` or `breaks`.

## v2.7.1 - 2026-12-14

### Fixed

- `check-fabric-conflicts`:
  - Tries to parse `fabric.mod.json` files with raw control characters (such as line breaks) inside strings.
  - A `fabric.mod.json` that still can't be parsed is skipped with a warning instead of failing the action.

## v2.7.0 - 2026-12-14

### Changed

- `check-fabric-conflicts`:
  - Renamed outputs `has-conflicts` → `has-fixes` and `conflicts` → `fixes`. Each fix now also has the mod's `name`.
  - Added `has-unresolved` and `unresolved` outputs listing conflicts with no fix and the dependents that caused them.
  - A candidate version is only chosen if its own requirements are met by the installed mods.
  - Versions and ranges are compared the way Fabric Loader does instead of with npm semver.
  - Dependencies on ids a mod `provides` are checked against that mod.
  - The highest matching version is chosen, and it must also fit the pack's Fabric Loader version and the other fixes.
  - Parsed `fabric.mod.json` data is cached between runs.

## v2.6.0 - 2026-12-13

### Added

- Resource pack workflows:
  - `pack-build.yml`
  - `pack-release.yml`
  - `pack-update-game-versions.yml`
- Actions:
  - `check-pack`
  - `check-pack-sounds`
  - `publish-pack`
  - `update-pack-game-versions`
  - `announce-discord`

## v2.5.1 - 2026-12-13

### Fixed

- Missing actions in release process

## v2.5.0 - 2026-12-13

### Changed

- Renamed reusable workflows:
  - `shared-update-node.yml` → `update-node.yml`
  - `shared-zizmor.yml` → `workflow-lint.yml`
- Renamed `update-node.yml` inputs:
  - `lock-major` → `keep-major-version`
  - `node-actions` → `update-workflow-usings`

## v2.4.0 - 2026-12-12

### Removed

- `mod-update-loom-gradle.yml` reusable workflow.

## v2.3.0 - 2026-12-10

### Added

- `update-gradle-properties` action:
  - Resolves the latest Minecraft toolchain versions plus any extra Modrinth mods and writes them into gradle.properties.
- New `loader` input and `file-url` output for the `get-latest-mod-version` action.
- Reusable workflows for mod projects, called via `SecretOnline/minecraft-actions/.github/workflows/<name>.yml`:
  - `mod-build.yml`, `mod-release.yml`, `mod-update-minecraft.yml`, `mod-update-loom-gradle.yml`, `shared-update-node.yml` and `shared-zizmor.yml`.

### Fixed

- `run-mc-client` now passes `-Drenderpearl.vulkan.allowcpudevice=true` so Minecraft 26.4+ accepts Mesa's software Vulkan device (llvmpipe) under Xvfb instead of failing with "No Vulkan capable devices".

## v2.2.1 - 2026-10-09

### Fixed

- NeoForge libraries are only included once in older versions in the `setup-mc-client` action.

## v2.2.0 - 2026-09-19

### Added

- `get-latest-mod-version` action:
  - Looks up the latest Modrinth version of a mod for a given Minecraft version, with an option to allow pre-release versions.

## v2.1.1 - 2026-07-11

### Added

- New output for the `screenshot-mc-client` action:
  - `url`: the uploaded artifact URL

## v2.1.0 - 2026-07-11

### Added

- `screenshot-mc-client` action:
  - Takes a screenshot and uploads it as an artifact.
- New outputs for the `run-mc-client` action:
  - `display` and `xauthority` for interacting with the virtual frame buffer.

## v2.0.2 - 2026-07-10

### Fixed

- `setup-mod-gradle` action not being able to resolve script.
  - Fixed by reverting it back to Bash.

## v2.0.1 - 2026-07-10

### Fixed

- Broken actions due to bug in release workflow.

## v2.0.0 - 2026-07-10

Nearly 3 years later and I'm back in this repo.

### Known Issues

Referring to these actions via `@main` is no longer possible due to them being JS based rather than Bash. Considering I was only using these actions in two repos prior to this and I don't think anyone else was, this shouldn't be an issue.

### Added

Many new actions!

- For running the game inside of GitHub Actions:
  - 4 new actions:
    - `setup-mc-server`
    - `setup-mc-client`
    - `run-mc-server`
    - `run-mc-client`
  - Each work with Vanilla, Fabric, and NeoForge.
- For working with modpacks:
  - `setup-packwiz` and `unpack-mrpack` are pretty generic.
  - `packwiz-update-pack`, `check-fabric-conflicts`, and `packwiz-install-versions` are meant to be used together to update a modpack somewhat automatically.
    - These are currently built around Fabric and Modrinth, as that's what I use it for and these actions are for me.

And behind the scenes, some new GitHub Actions workflow to help me keep these up-to-date:

- `ci.yml` to ensure the actions in this repo still run after making changes.
- `update-node.yml` to keep Node updated. Can be invoked manually to bump to a new major version when GitHub updates their runners.
- `sync-actions-versions.yml` to make sure that the versions of actions in the READMEs match what Dependabot updates them to.

### Changed

- All existing actions have been ported to Node.js
  - The exception is `setup-mod-gradle`, since it's a composite action. However its sub-action `resolve-java` has been converted.

## v1.0.0 - 2023-07-22

Initial release

### Added

- `setup-mod-gradle`
  - Find the `java_version` key in `gradle.properties`, installs that version of Java, then sets up Gradle.
- `get-update-versions`
  - Get the latest release versions of Minecraft, Fabric, NeoForge, and their immediate dependencies.
- `get-test-matrix`
  - Find the `minecraft_version_range` key in `gradle.properties`, then returns JSON string containing Minecraft versions matching the range.
  - The resulting JSON array contains objects of the shape: `{ name: string; minecraft-version: string; java-version: string; }`.
