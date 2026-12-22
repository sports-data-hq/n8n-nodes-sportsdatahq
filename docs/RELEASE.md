# Releasing

The package is published by `.github/workflows/publish.yml` when a version tag is pushed. The workflow runs `npm run release` (lint, build, `npm publish --provenance`). n8n requires GitHub Actions publishing with provenance for community nodes.

## One-time setup (npm trusted publisher)

1. Sign in to npmjs.com as a maintainer of `n8n-nodes-sportsdatahq`.
2. Open the package, then Settings, then Trusted Publisher, and choose GitHub Actions.
3. Enter: organization or user `sports-data-hq`, repository `n8n-nodes-sportsdatahq`, workflow filename `publish.yml`, environment empty.
4. Save. Leave the `NPM_TOKEN` repository secret unset: the workflow then publishes through GitHub's OIDC token with no stored secret.

Fallback: create a granular npm token with read and write access to this package only and store it as the repository secret `NPM_TOKEN`. The workflow writes it to `.npmrc` when it is set.

The workflow needs `@n8n/node-cli` 0.23 or newer (`npm ls @n8n/node-cli`).

## Release 1.0.0

1. Merge branch `v1-operations` into `main` through a pull request. Wait for CI (lint, build, tests) to pass.
2. On `main`, in a clean checkout: `git pull`, `npm ci`, `npm run lint`, `npm test`, `npm run build`.
3. Check `package.json` says `"version": "1.0.0"`. If you prefer `npm run release` to bump and tag for you, set the version back to `0.1.2` first and choose 1.0.0 in the prompt.
4. Tag and push. The tag must match the version, with no `v` prefix:
   ```
   git tag 1.0.0
   git push origin 1.0.0
   ```
5. Watch the Publish workflow in the Actions tab. When it is green, `npm view n8n-nodes-sportsdatahq version` shows `1.0.0` and the npm page shows a provenance badge.
6. Run the scan against the published package: `npx @n8n/scan-community-package n8n-nodes-sportsdatahq`.
7. Submit the new version for verification in the n8n Creator Portal and mention that the two review points are addressed: resources and operations with typed fields and Additional Fields, and Return All and Limit on every list. Note that node version 1 stays in the package only so saved workflows keep working.

## After publishing

Install the package on a test n8n, open a workflow saved with 0.1.x and check it still runs, then add a new SportsDataHQ node and confirm it is version 2.

## Updating field definitions

When a sport's API gains or renames arguments, run `npm run generate:schema`, then `npm test`. Fix any operation the tests flag in `nodes/SportsDataHq/v2/operations.ts`.
