#!/usr/bin/env bash
# AC-011.12: the screenshot tests. The test server and its database run here; the browser runs
# inside the Playwright Docker image, so this computer and CI draw the same pixels.
#   npm run test:look                          compare with the approved pictures
#   npm run test:look -- --update-snapshots    make new pictures, which then need the owner's yes
# If the image can't run or can't reach the server, this fails. It never runs outside the image.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

version="$(node -p 'require("@playwright/test/package.json").version')"
image="mcr.microsoft.com/playwright:v$version-noble"
origin=https://127.0.0.1:4330
answers() { curl -ksf --max-time 2 "$origin/api/health" >/dev/null 2>&1; }

# Somebody else's server on the port would be photographed instead of this worktree's app.
if answers; then
  echo "look: something already answers on $origin. Wait for the browser tests to finish." >&2
  exit 1
fi

bash scripts/db.sh up
node_modules/.bin/vite build --logLevel warn

TZ=UTC node --import tsx tests/browser/server.ts &
server=$!
trap 'kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true' EXIT
for _ in $(seq 120); do
  answers && break
  kill -0 "$server" 2>/dev/null || { echo "look: the test server stopped while starting" >&2; exit 1; }
  sleep 0.5
done
answers || { echo "look: the test server did not start" >&2; exit 1; }

docker run --rm --init --network host --ipc host \
  --user "$(id -u):$(id -g)" -e HOME=/tmp -e PW_LOOK=1 -e CI -e TZ=UTC \
  -v "$PWD:$PWD" -w "$PWD" "$image" \
  node node_modules/@playwright/test/cli.js test "$@"
