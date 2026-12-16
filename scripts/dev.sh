#!/usr/bin/env bash
# Runs the preview: database, server on 4311, screens on 4310, and the private link.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export PATH="$PWD/node_modules/.bin:$PATH"

bash scripts/db.sh up
tsx src/server/commands/migrate.ts

# Changes are accepted only from this copy's own addresses: its link and the local one (AC-001.10).
origins="http://127.0.0.1:4310"
# The link is optional, so the preview also works without Tailscale.
if link="$(bash scripts/preview-link.sh on 4310)"; then
  host="${link#https://}"
  export PREVIEW_HOST="${host%%:*}"
  origins="$origins,$link"
  echo "dev: your private link is $link"
fi
export APP_ORIGINS="$origins"

trap 'trap - EXIT; kill $(jobs -p) 2>/dev/null || true' EXIT INT TERM
if [[ "${1:-}" == "--built" ]]; then
  # The built preview: the service worker, manifest and version header only exist after a build.
  tsx watch --clear-screen=false src/server/main.ts &
  vite build --watch --logLevel warn &
  vite preview --logLevel warn &
  # If any one stops, stop all, so a half-working preview is never left running.
  wait -n
else
  tsx watch --clear-screen=false src/server/main.ts &
  vite &
  # If either one stops, stop both, so a half-working preview is never left running.
  wait -n
fi
