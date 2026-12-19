# Minecraft Actions

> [!NOTE]
> This release was generated from [`84a907da8bf33d3b4ae99c41ddb7c9288ebc9d15`](https://github.com/SecretOnline/minecraft-actions/commit/84a907da8bf33d3b4ae99c41ddb7c9288ebc9d15).

A collection of GitHub actions for my projects.

> [!CAUTION]
> I **_strongly_** advise that you don't rely on these actions. I do not have any sort of versioning scheme or support policy for these.

## Reusable workflows

This repo also contains some re-usable workflows for common operations.

| Workflow | Purpose |
| --- | --- |
| `mod-build.yml` | Build, optional datagen check (`datagen: true`), optional Fabric client game tests (`gametest: true`), and a live client/server test across the `get-test-matrix` versions. |
| `mod-release.yml` | Publish with `./gradlew publishMods`, using release notes from `CHANGELOG.md`. |
| `mod-update-minecraft.yml` | Open a PR updating gradle.properties to a new Minecraft version (see `update-gradle-properties`). |
| `pack-build.yml` | Check a resource pack (see `check-pack`) and upload its zip as the `pack` artifact. Also builds data-only mod jars. |
| `pack-release.yml` | Publish a resource pack or data-only mod to GitHub, Modrinth and CurseForge, using release notes from `CHANGELOG.md`, and announce it on Discord. |
| `pack-update-game-versions.yml` | Add new Minecraft releases to a resource pack's or data-only mod's latest version on Modrinth and CurseForge (see `update-pack-game-versions`). |
| `update-node.yml` | Open a PR updating `.node-version` (and `@types/node` when there's a `tsconfig.json`). |
| `workflow-lint.yml` | Lint GitHub Actions workflows. |

```yaml
jobs:
  build:
    permissions:
      contents: read
      pull-requests: write
    uses: SecretOnline/minecraft-actions/.github/workflows/mod-build.yml@v2
    with:
      datagen: true
```

The calling job must grant every permission the called workflow's jobs need, and pass secrets explicitly (for example `CREATE_PR_PAT`, `MODRINTH_TOKEN`).

## Development

Actions are written in TypeScript (`src/`) and bundled with [esbuild](https://esbuild.github.io/) into a `dist/index.js` per action, which is what each `action.yml`'s `runs.main` points at. `dist/` is not committed on `main` — it's built fresh in CI and in the release workflow.

```sh
npm ci
npm run build       # bundle src/* into each action's dist/index.js
npm run typecheck   # tsc --noEmit
npm test            # vitest unit tests
```

`setup-mod-gradle` remains a composite action (it calls third-party marketplace actions for Java/Gradle setup).

### Testing locally

- **[github/local-action](https://github.com/github/local-action)** — fastest inner loop for a single `node24` action. Runs `src/<action>/index.ts` directly (no build step) against a `.env` file of `INPUT_*` values. Only exercises one action at a time, not a full composite/workflow.
- **[nektos/act](https://github.com/nektos/act)** — runs actual workflows/composite actions in Docker against the real `action.yml` files. Needs `dist/` built first (`npm run build`), since `act` executes the `main` entry point directly like real GitHub Actions does. Use this to exercise `setup-mod-gradle` end-to-end, including its marketplace-action steps.
