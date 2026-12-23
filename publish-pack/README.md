# Publish pack

Publishes a resource pack zip, or a mod jar that only contains data, to Modrinth and CurseForge as a new release.

Nothing is uploaded until these all pass:

- both tokens work
- Modrinth doesn't already have the version number
- Modrinth and CurseForge both know every game version
- CurseForge knows every loader

Then the upload order avoids leaving a version on one site but not the other:

1. Create the Modrinth version as a draft.
2. Upload to CurseForge. If this fails, the Modrinth draft is deleted.
3. List the Modrinth version.

CurseForge goes last because its API can't delete files. If step 3 fails, the action says which draft to list by hand.

`pack-release.yml` uses this along with the changelog, GitHub release and Discord steps.

## Usage

```yaml
- uses: SecretOnline/minecraft-actions/publish-pack@v2
  id: publish
  with:
    file: FairlyBalancedMusic-v1.2.0.zip
    version: 1.2.0
    game-versions: "[26.2,26.4]"
    changelog: ${{ steps.changelog.outputs.release-notes }}
    modrinth-token: ${{ secrets.MODRINTH_TOKEN }}
    curseforge-token: ${{ secrets.CURSEFORGE_TOKEN }}
```

`project.json` provides the pack name and project IDs:

```json
{
  "name": "Fairly Balanced Music",
  "modrinth-id": "J0yQda7B",
  "curseforge-id": 1435764
}
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `file` | Yes | | Path to the pack zip or mod jar. |
| `version` | Yes | | Pack version without the `v`, e.g. `1.2.0`. Becomes version number `v1.2.0` and display name `<name> v1.2.0`. |
| `game-versions` | Yes | | Minecraft versions or ranges, separated by spaces or newlines: `[1.21.9,26.4]` (inclusive), `[26.2,)` (26.2 onwards), `[26.1,26.4)` (excludes 26.4) or `26.4`. Ranges only include full releases. |
| `changelog` | No | | Markdown changelog. |
| `loaders` | No | `minecraft` | Modrinth loaders, separated by spaces, commas or newlines. |
| `project-json` | No | `project.json` | Path to the pack's `project.json`. |
| `modrinth-token` | Yes | | Modrinth token that can read, create and edit versions. |
| `curseforge-token` | Yes | | CurseForge API token. |
| `dry-run` | No | `false` | Run the checks without uploading. |
| `modrinth-api-url` | No | `https://api.modrinth.com/v2` | Set to `https://staging-api.modrinth.com/v2` to test against Modrinth's staging site. |

## Outputs

| Name | Description |
| --- | --- |
| `display-name` | Display name on both sites, e.g. `Fairly Balanced Music v1.2.0`. |
| `game-version-range` | First and last game version, e.g. `26.2–26.4`. |
| `icon-url` | The Modrinth project's icon, or empty. |
| `modrinth-version-id` | ID of the new Modrinth version. Empty in a dry run. |
| `modrinth-version-url` | Link to the new Modrinth version. Empty in a dry run. |
| `curseforge-file-id` | ID of the new CurseForge file. Empty in a dry run. |
