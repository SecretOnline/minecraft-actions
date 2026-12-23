# Announce on Discord

Posts a release announcement to a Discord webhook. Link buttons only work on a webhook owned by a Discord application.

## Usage

```yaml
- uses: SecretOnline/minecraft-actions/announce-discord@v2
  with:
    webhook-url: ${{ secrets.DISCORD_WEBHOOK_URL }}
    username: Fairly Balanced Music
    avatar-url: ${{ steps.publish.outputs.icon-url }}
    thumbnail-url: ${{ steps.publish.outputs.icon-url }}
    color: "#5b8c3a"
    message: Fairly Balanced Music v1.2.0 for Minecraft 26.2–26.4 has been released!
    buttons: |
      Modrinth=${{ steps.publish.outputs.modrinth-version-url }}
```

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `webhook-url` | Unless dry run | | Discord webhook URL. |
| `username` | Yes | | Name the message is posted under. |
| `avatar-url` | No | | Avatar for the message. |
| `message` | Yes | | Embed text. |
| `color` | No | | Embed colour as `#RRGGBB`. |
| `thumbnail-url` | No | | Image in the corner of the embed. |
| `buttons` | No | | Link buttons, one per line as `Label=URL`. |
| `dry-run` | No | `false` | Log the message instead of posting it. |
