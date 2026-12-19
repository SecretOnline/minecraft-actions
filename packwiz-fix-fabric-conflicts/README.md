# Packwiz fix Fabric conflicts

Finds and fixes conflicts between the Fabric mods in a [packwiz](https://packwiz.infra.link/) pack, editing the pack in place. Run it after updating mods (e.g. with [`packwiz-update-pack`](../packwiz-update-pack)) and before committing.

A mod conflicts if its version is outside a range another installed mod `depends` on, or inside a range another installed mod `breaks`. For each conflicting mod, the action:

1. Checks that mod's newest Modrinth versions and installs the highest one that satisfies every declared range against it. A candidate is only chosen if its own `depends` and `breaks` are also satisfied by the installed mods and the pack's Fabric Loader version (from `pack.toml`). Only release versions are considered unless the installed version is a beta (betas allowed) or alpha (anything allowed).
2. If no version fits, reverts that mod and the mods whose ranges it fails to their versions in `HEAD`. Mods that aren't in `HEAD` (added by this update) are deleted.

It then runs `packwiz refresh` and checks again, repeating until nothing conflicts. This matters when a revert exposes another conflict: for example, reverting Iris and Voxy can leave an updated Sodium that `breaks` the older Iris, so the next round reverts Sodium too. Because `HEAD` is assumed to be a working pack, reverting always gets there in the end.

Conflicts that are already present in `HEAD` can't be fixed by reverting, so they're left as-is and reported in `unresolved`. If conflicts still remain after 10 rounds, the action fails.

The action needs `packwiz` on the `PATH` (see [`setup-packwiz`](../setup-packwiz)) and must run inside the git checkout of the pack.

## Usage

```yaml
steps:
  - uses: SecretOnline/minecraft-actions/packwiz-update-pack@v2
    with:
      working-directory: 1.21.11

  - uses: SecretOnline/minecraft-actions/packwiz-fix-fabric-conflicts@v2
    id: fix-conflicts
    with:
      working-directory: 1.21.11
      minecraft-version: "1.21.11"
      loader: fabric
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `working-directory` | No | `.` | Pack directory containing `pack.toml` and a `mods/` subdirectory of `*.pw.toml` files. |
| `minecraft-version` | Yes | | Minecraft version to filter candidate Modrinth versions by. |
| `loader` | Yes | | Mod loader to filter candidate Modrinth versions by (e.g. `fabric`). |
| `max-versions-to-search` | No | `10` | How many of a mod's newest Modrinth versions (after filtering by release type) to check when looking for a fix. The highest matching version among them is chosen. |

## Outputs

| Name | Description |
| --- | --- |
| `has-changes` | Whether the action installed a fix or reverted a mod. |
| `fixes` | JSON array of `{ platform, mod, version, name, file }` for each mod the action installed a different version of and kept: a Modrinth project ID and version ID, the mod's display name and its `.pw.toml` path (prefixed with `working-directory`). |
| `reverted` | JSON array of `{ name, file, reason }` for each mod reverted to its version in `HEAD`, or deleted if it wasn't in `HEAD`. `reason` is a plain-text description of the conflict that caused it. |
| `has-unresolved` | Whether conflicts remain that are also present in `HEAD`. |
| `unresolved` | JSON array of `{ name, file, mod, installedVersion, dependents: [{ name, file, relation, range }] }` for each conflict left as-is. `dependents` lists only the mods whose ranges the installed version fails, with `relation` set to `depends` or `breaks`. |

## Version matching

Versions and ranges are compared the way Fabric Loader does, not with npm `semver`. Missing components count as zero (`7.1` is `7.1.0`), any number of components is allowed (`1.2.3.4`), `^` only pins the major version even for `0.x`, `~` pins major and minor, and `1.x` / `1.2.x` wildcards work. Versions that aren't numeric (e.g. `mc1.21-0.5.0`) only match by exact string, as in Fabric. Array-valued `depends` and `breaks` entries match if any one range matches, and `||` inside a single range string isn't treated as "or", matching Fabric. Version components too big for a Java `int` make the version a plain string, as in Fabric. A range Fabric would reject as invalid (such as `>1.x`) is skipped and logged.

Dependencies on an id another mod `provides` are checked against the providing mod. If two installed mods have the same id, only the first by file name is checked. If two fixes chosen in the same round conflict with each other, the one whose own requirement fails is reverted instead; which one that is can depend on file name order.

## Caching

The `id`, `version`, `depends`, `breaks` and `provides` read from each jar are cached with `@actions/cache`, keyed by `working-directory`, so later runs only download jars whose URLs changed. Only the entries a run used are saved, so mods removed from the pack drop out of the cache. The cache is saved even if the run fails, and an unreadable cache file is treated as empty.

## Known limitation

When no version of a mod fits, the action doesn't search for an older version of the mods that caused it. It reverts them to `HEAD` instead. For example, if mod B's update needs dependency D `~2.0` but mod A still needs D `~1.0`, B and D both go back to their `HEAD` versions; the action doesn't look for a version of B that still accepts D `1.x`.

Modrinth-only in this version - mods tracked via `[update.curseforge]` are not scanned.
