#!/usr/bin/env bash
# Makes one reset link for an email. Runs as the database owner role, like migrate.
#   npm run password-link -- name@example.com
# .env doesn't know the preview's private link, so ask preview-link.sh for it. Never set
# APP_ORIGINS here: that would give the live copy the preview's link.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export PATH="$PWD/node_modules/.bin:$PATH"

preview_link=""
if link="$(bash scripts/preview-link.sh show 4310 2>/dev/null)"; then
  preview_link="$link"
fi
export PREVIEW_LINK="$preview_link"

exec tsx src/server/commands/password-link.ts "$@"
