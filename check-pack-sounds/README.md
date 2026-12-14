# Check pack sounds

Checks that every sound in a pack's `sounds.json` files has a matching `.ogg` file in the pack. A typo in a sound name doesn't break the pack so it's easy to miss.

Sounds in the `minecraft` namespace are skipped, since the game provides them. References to other sound events (`"type": "event"`) are skipped too.

## Usage

```yaml
jobs:
  check-sounds:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false

      - uses: SecretOnline/minecraft-actions/check-pack-sounds@v2
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `pack-directory` | No | `pack` | Directory containing the pack's `assets` folder. |
