#!/usr/bin/env bash
# Makes one reset link for an email. Runs as the database owner role, like migrate.
#   npm run password-link -- name@example.com
# .env doesn't know the preview's private link, so ask preview-link.sh for it. Never set
# APP_ORIGINS here: that would give the live copy the preview's link.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$here/.."
export PATH="$PWD/node_modules/.bin:$PATH"

# Only the preview asks preview-link.sh; the live copy already has its own https address.
preview_link=""
if [ "${APP_COPY:-preview}" = "preview" ]; then
  if link="$(bash "$here/preview-link.sh" show 4310 2>/dev/null)"; then
    preview_link="$link"
  fi
fi
export PREVIEW_LINK="$preview_link"

exec tsx src/server/commands/password-link.ts "$@"
