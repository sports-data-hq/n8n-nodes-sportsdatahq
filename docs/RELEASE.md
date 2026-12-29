# Releasing

The package is published by `.github/workflows/publish.yml` when a version tag is pushed. The workflow runs `npm run release` (lint, build, `npm publish --provenance`). n8n requires GitHub Actions publishing with provenance for community nodes.

## One-time setup (npm trusted publisher)

1. Sign in to npmjs.com as a maintainer of `n8n-nodes-sportsdatahq`.
2. Open the package, then Settings, then Trusted Publisher, and choose GitHub Actions.
3. Enter: organization or user `sports-data-hq`, repository `n8n-nodes-sportsdatahq`, workflow filename `publish.yml`, environment empty.
4. Save. Leave the `NPM_TOKEN` repository secret unset: the workflow then publishes through GitHub's OIDC token with no stored secret.

Fallback: create a granular npm token with read and write access to this package only and store it as the repository secret `NPM_TOKEN`. The workflow writes it to `.npmrc` when it is set.

The workflow needs `@n8n/node-cli` 0.23 or newer (`npm ls @n8n/node-cli`).

## Release a version

1. Set the new version in `package.json` and `package-lock.json` (`npm version <x.y.z> --no-git-tag-version`) in a pull request. Wait for CI (lint, build, tests) and merge.
2. On `main`, tag the merge commit and push the tag. The tag must match the version, with no `v` prefix:
   ```
   git tag 2.0.0
   git push origin 2.0.0
   ```
3. Watch the Publish workflow in the Actions tab. When it is green, `npm view n8n-nodes-sportsdatahq version` shows the new version and the npm page shows a provenance badge.
4. Run the scan against the published package: `npx @n8n/scan-community-package n8n-nodes-sportsdatahq`. It should pass with no warnings.
5. Resubmit the package in the n8n Creator Portal.

## Updating field definitions

When a sport's API gains or renames arguments, run `npm run generate:schema`, then `npm test`. Fix any operation the tests flag in `nodes/SportsDataHq/v2/operations.ts`.
