#!/usr/bin/env bash
# Build used by Render: compiles the API, then fetches and builds the Angular
# front-end so a single service serves both from the same origin.
set -euo pipefail

FRONT_REPO="${FRONT_REPO:-https://github.com/cristiancervera/aureus.git}"
FRONT_BRANCH="${FRONT_BRANCH:-claude/sleepy-hypatia-osphtt}"

echo "==> API: install & build"
npm ci --include=dev --no-audit --no-fund
npm run build

echo "==> Web: $FRONT_REPO@$FRONT_BRANCH"
rm -rf .web-src web
git clone --depth 1 --branch "$FRONT_BRANCH" "$FRONT_REPO" .web-src
(cd .web-src && npm ci --include=dev --no-audit --no-fund && npx ng build --configuration production)
mv .web-src/dist/aureus/browser web
rm -rf .web-src

echo "==> Pruning dev dependencies"
npm prune --omit=dev --no-audit --no-fund
