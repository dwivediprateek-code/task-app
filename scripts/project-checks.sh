#!/usr/bin/env bash
# Every project check. Run it through scripts/check.sh, which adds the spec gate.
#   project-checks.sh         everything
#   project-checks.sh --fast  only what needs no database, browser or network (the commit hook)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export PATH="$PWD/node_modules/.bin:$PATH"

[ -d node_modules ] || { echo "checks: run bash scripts/setup-worktree.sh first" >&2; exit 1; }

step() { # name command...
  local name="$1" log status=0; shift
  log="$(mktemp)"
  "$@" >"$log" 2>&1 || status=$?
  if [ "$status" = 0 ]; then
    echo "  ok    $name"
  else
    echo "  FAIL  $name"; cat "$log"
  fi
  rm -f "$log"
  return "$status"
}

tracked() { git ls-files -z -co --exclude-standard | grep -zv '^package-lock\.json$'; }
secrets() { # deleted but uncommitted files are still listed, so skip what isn't there
  tracked | while IFS= read -r -d '' f; do [ -f "$f" ] && printf '%s\0' "$f"; done \
    | xargs -0 secretlint --no-glob
}

step "format and lint" biome ci --error-on-warnings .
step "types" npm run -s typecheck
step "boundaries" npm run -s boundaries
step "secrets" secrets
step "ruled-out words" npm run -s words
step "look tokens" npm run -s look
[ "${1:-}" = --fast ] && exit 0

step "database" bash scripts/db.sh up
step "rule and server tests" vitest run
step "browser tests, phone and desktop" playwright test
step "dependency audit" npm audit --audit-level=moderate
