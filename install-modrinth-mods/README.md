# Install Modrinth mods

Downloads the newest Modrinth version of each listed mod for a Minecraft version and loader, along with their required dependencies, and installs them into one or more directories.

Dependencies are followed recursively. If a dependency is pinned to a specific version, that version is used; otherwise the newest version matching the Minecraft version and loader is used. Each project is installed once, even if it's listed by slug and also depended on by ID. Every file is checked against the SHA-1 hash Modrinth provides.

## Usage

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: SecretOnline/minecraft-actions/install-modrinth-mods@v2
        with:
          mods: |
            tiny-flowers
            biomes-o-plenty
          minecraft-version: "26.3"
          loader: fabric
          directories: |
            server/mods
            client/mods
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `mods` | Yes | | Modrinth project IDs or slugs, one per line. |
| `minecraft-version` | Yes | | Minecraft version the mods must support. |
| `loader` | Yes | | Mod loader the mods must support (e.g. `fabric` or `neoforge`). |
| `allow-pre-release` | No | `false` | Also consider beta and alpha versions, for dependencies too. Pinned dependencies are used as-is. |
| `directories` | No | `mods` | Directories to install the jars into, one per line. Created if missing. |

## Outputs

| Name | Description |
| --- | --- |
| `files` | JSON array of the installed file names. |
