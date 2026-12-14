# Check Fabric mod conflicts

Scans every installed Fabric mod's `fabric.mod.json` `depends` block against the pack's currently installed mods. For any mod that fails a dependent's declared version range, checks that mod's newest Modrinth versions and picks the highest one that satisfies every declared range against it - not just one hard-coded pair. A candidate is only chosen if its own requirements are also met by the installed mods and the pack's Fabric Loader version (from `pack.toml`). Only release versions are considered unless the installed version is a beta (betas allowed) or alpha (anything allowed). After choosing, fixes are re-checked against each other, and any that would conflict are moved to `unresolved`.

Conflicts it can't fix are reported in `unresolved`, together with the dependents whose ranges failed, so the caller can fall back to something it knows works.

## Usage

```yaml
steps:
  - uses: SecretOnline/minecraft-actions/check-fabric-conflicts@v2
    id: check-conflicts
    with:
      working-directory: 1.21.11
      minecraft-version: "1.21.11"
      loader: fabric

  - uses: SecretOnline/minecraft-actions/packwiz-install-versions@v2
    if: steps.check-conflicts.outputs.has-fixes == 'true'
    with:
      working-directory: 1.21.11
      versions: ${{ steps.check-conflicts.outputs.fixes }}

  - name: Revert mods with unresolved conflicts
    if: steps.check-conflicts.outputs.has-unresolved == 'true'
    env:
      UNRESOLVED: ${{ steps.check-conflicts.outputs.unresolved }}
    run: |
      jq -r '.[] | .file, .dependents[].file' <<< "$UNRESOLVED" | sort -u | while read -r file; do
        if [ -n "$(git ls-tree --name-only HEAD -- "$file")" ]; then
          git checkout HEAD -- "$file"
        else
          rm -f "$file"
        fi
      done
      (cd 1.21.11 && packwiz refresh)
```

The revert step runs after the fixes are installed, so if a fixed mod is also listed in `unresolved`, the revert wins and that mod goes back to its version in `HEAD`. Files that aren't in `HEAD` (mods added by this update) are deleted.

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `working-directory` | No | `.` | Pack directory containing a `mods/` subdirectory of `*.pw.toml` files. |
| `minecraft-version` | Yes | | Minecraft version to filter candidate Modrinth versions by. |
| `loader` | Yes | | Mod loader to filter candidate Modrinth versions by (e.g. `fabric`). |
| `max-versions-to-search` | No | `10` | How many of a dependency's newest Modrinth versions (after filtering by release type) to check. The highest matching version among them is chosen. |

## Outputs

| Name | Description |
| --- | --- |
| `has-fixes` | Whether any conflict has a fix in `fixes`. |
| `fixes` | JSON array of `{ platform, mod, version, name }`, each a Modrinth project ID and version ID to install to resolve a detected conflict, plus the mod's display name. Suitable as-is for [`packwiz-install-versions`](../packwiz-install-versions)'s `versions` input. |
| `has-unresolved` | Whether any conflict has no fix within `max-versions-to-search`, or had its fix dropped for conflicting with another fix. |
| `unresolved` | JSON array of `{ name, file, mod, installedVersion, dependents: [{ name, file, range }] }` for each conflict with no fix. `file` is the mod's `.pw.toml` path, prefixed with `working-directory`. `dependents` lists only the mods whose ranges the installed version fails. |

## Version matching

Versions and ranges are compared the way Fabric Loader does, not with npm `semver`. Missing components count as zero (`7.1` is `7.1.0`), any number of components is allowed (`1.2.3.4`), `^` only pins the major version even for `0.x`, `~` pins major and minor, and `1.x` / `1.2.x` wildcards work. Versions that aren't numeric (e.g. `mc1.21-0.5.0`) only match by exact string, as in Fabric. Array-valued `depends` entries pass if any one range passes, and `||` inside a single range string isn't treated as "or", matching Fabric. Version components too big for a Java `int` make the version a plain string, as in Fabric. A range Fabric would reject as invalid (such as `>1.x`) is skipped and logged.

Dependencies on an id another mod `provides` are checked against the providing mod. If two installed mods have the same id, only the first by file name is checked. If two fixes conflict with each other, the one whose own requirement fails is dropped; which one that is can depend on file name order.

## Caching

The `id`, `version`, `depends` and `provides` read from each jar are cached with `@actions/cache`, keyed by `working-directory`, so later runs only download jars whose URLs changed. Only the entries a run used are saved, so mods removed from the pack drop out of the cache. The cache is saved even if the run fails, and an unreadable cache file is treated as empty.

## Known limitation

This action only ever adjusts the *flagged dependency's* own version - it treats every dependent's currently-declared range as fixed. This breaks down when a dependent's own fresh update is what made a constraint unsatisfiable in the first place: e.g. mod A requires dependency D `~1.0` (unchanged), mod B's latest version requires D `~2.0` but B's prior version required `~1.0`, and D just got updated to `2.0`. Intersecting the declared ranges against D gives `~1.0 ∩ ~2.0` = empty - no version of D satisfies both, so the search exhausts its bound and finds nothing. This action logs a warning and reports D in `unresolved`, with B among its `dependents`, so the caller can revert both; it does not attempt to roll back mod B itself. Resolving this class of conflict would require a joint search across the whole connected conflict cluster, not a single linear walk on one mod's version history.

Modrinth-only in this version - mods tracked via `[update.curseforge]` are not scanned.
