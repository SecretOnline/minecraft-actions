# Update pack game versions

Adds new Minecraft releases to a resource pack's (or data-only mod's) latest release on Modrinth and CurseForge. It's for packs that keep working across game versions, where a new Minecraft release shouldn't need a new pack version.

How it decides what to change:

1. Takes the latest release version on Modrinth.
2. Adds every full Minecraft release newer than the newest version it lists, so releases between runs aren't missed. Snapshots, pre-releases and release candidates are never added.
3. Finds the CurseForge file with the same file name and sets its versions to match the Modrinth list. CurseForge replaces a file's whole list on update, so anything CurseForge has that Modrinth doesn't, other than loaders, is removed.

Every game version is checked against CurseForge before either site changes. If CurseForge doesn't have a new Minecraft version yet, the action fails and changes nothing, and the next scheduled run tries again.

## Limitations

- The CurseForge file is found through the CurseForge website's own API, which is undocumented and could change.
- That API only lists approved files, so a file still in review can't be updated.
- The Modrinth version is the source of truth. Remove a game version on Modrinth first, or the next run puts it back on CurseForge.

## Usage

```yaml
- uses: SecretOnline/minecraft-actions/update-pack-game-versions@v2
  with:
    modrinth-token: ${{ secrets.MODRINTH_TOKEN }}
    curseforge-token: ${{ secrets.CURSEFORGE_TOKEN }}
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `project-json` | No | `project.json` | Path to the pack's `project.json`. |
| `modrinth-token` | Unless dry run | | Modrinth token that can edit versions. |
| `curseforge-token` | Unless dry run | | CurseForge API token. Without it, a dry run can't check CurseForge's game versions. |
| `dry-run` | No | `false` | Log what would change without changing it. |

## Outputs

| Name | Description |
| --- | --- |
| `added-versions` | JSON array of added Minecraft versions, e.g. `["26.4.1"]`. |
| `modrinth-version-id` | ID of the Modrinth version that was checked. |
| `curseforge-file-id` | ID of the matching CurseForge file. |
