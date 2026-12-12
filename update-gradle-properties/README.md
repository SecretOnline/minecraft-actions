# Update gradle.properties

Resolves the latest Minecraft toolchain versions (Minecraft, Java, NeoForm, NeoForge, Fabric Loader and Fabric API, the same lookups as [`get-update-versions`](../get-update-versions)) plus the latest Modrinth version of any extra mods, and writes them into a gradle.properties file.

Only keys that already exist in the file are replaced. Missing keys are not appended; a warning is emitted for each one instead.

| Property | Value |
| --- | --- |
| `minecraft_version` | Resolved Minecraft version |
| `minecraft_version_range` | `[<numeric version>,)` |
| `java_version` | Java major version |
| `neo_form_version` | Latest NeoForm |
| `neoforge_version` | Latest NeoForge |
| `fabric_loader_version` | Latest stable Fabric Loader |
| `fabric_version` | Latest Fabric API |

## Usage

```yaml
- uses: SecretOnline/minecraft-actions/update-gradle-properties@v2
  id: update
  with:
    mods: |
      modmenu_version=modmenu
    allow-pre-release: true

- env:
    UPDATES: ${{ steps.update.outputs.updates }}
  run: echo "${UPDATES}" | jq -r '.[] | "\(.name): \(.version)"'
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `minecraft-version` | No | Latest release | Minecraft version to update to. |
| `gradle-properties` | No | `gradle.properties` | Path to the gradle.properties file to update in place. |
| `mods` | No | | Extra mods, one per line as `property=modrinth-id`. |
| `allow-pre-release` | No | `false` | Allow beta/alpha versions when resolving `mods`. |

## Outputs

| Name | Description |
| --- | --- |
| `minecraft-version` | The resolved Minecraft version. |
| `java-version` | Java major version for the resolved Minecraft version. |
| `updates` | JSON array of written properties, each with `name`, `property`, `version`, and `release-type` for mods. |
