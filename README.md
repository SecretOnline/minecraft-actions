# Minecraft Actions

> [!NOTE]
> This release was generated from [`c5b53f804eaf8552b41884aa8cf878a52bad6dbf`](https://github.com/SecretOnline/minecraft-actions/commit/c5b53f804eaf8552b41884aa8cf878a52bad6dbf).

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
| `mod-update-loom-gradle.yml` | Open a PR updating Loom, ModDevGradle and the Gradle wrapper. |
| `shared-update-node.yml` | Open a PR updating `.node-version` (and `@types/node` when there's a `tsconfig.json`). |
| `shared-zizmor.yml` | Run zizmor static analysis. |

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
