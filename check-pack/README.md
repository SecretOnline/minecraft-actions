# Check pack

Checks a resource pack or data pack for problems that would stop it loading. Every `.json` and `.mcmeta` file must parse, and `pack.mcmeta` must have a description and either `min_format`/`max_format` or `pack_format`. Problems show up as annotations on the files.

`pack-build.yml` runs this before building the zip.

## Usage

```yaml
- uses: SecretOnline/minecraft-actions/check-pack@v2
  with:
    pack-directory: pack
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `pack-directory` | No | `pack` | Directory containing `pack.mcmeta`. |
