#!/usr/bin/env bash
# Every project check. Run it through scripts/check.sh, which adds the spec gate.
#   project-checks.sh                       everything (2 primary browsers locally; all 4 when CI=true or PW_ALL_BROWSERS=1)
#   project-checks.sh --fast                only what needs no database, browser or network (the commit hook)
#   project-checks.sh --feature <paths...>  --fast plus only the named Vitest and/or Playwright test files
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
    rm -f "$log"
  else
    # Keep agent threads small: failing test names and the last lines only, full log on disk.
    local saved="test-results/check-logs/$(tr -c 'a-z0-9\n' '-' <<<"$name" | tr -s '-').log"
    mkdir -p test-results/check-logs; mv "$log" "$saved"
    echo "  FAIL  $name (full log: $saved)"
    grep -E '^\s+[0-9]+\) |✘|FAIL ' "$saved" | head -20 || true
    echo "  ---- last 40 lines ----"
    tail -40 "$saved"
  fi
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

# Ratchet checks: today's problems are recorded in scripts/baselines/, new ones fail, and the numbers
# only go down. Raising a baseline needs the owner's yes. When a file gets better, show the command
# that locks the gain in.
ratchet_step() { # name command...
  local name="$1" out status=0; shift
  out="$("$@" 2>&1)" || status=$?
  if [ "$status" = 0 ]; then
    echo "  ok    $name"
    case "$out" in *"better than the baseline"*) echo "        ${out#*; }" ;; esac
  else
    echo "  FAIL  $name"; echo "$out"
  fi
  return "$status"
}
ratchet_step "look tokens" node scripts/check-tokens.mjs --dir src/web
# Stricter than the step above: it also reads the font shorthand, var() fallbacks and values over several lines.
step "look tokens, strict" npm run -s look
ratchet_step "file size" node scripts/check-file-size.mjs --dir src --max 350 --baseline scripts/baselines/file-size.json
[ "${1:-}" = --fast ] && exit 0

if [ "${1:-}" = --feature ]; then
  shift
  if [ "$#" = 0 ]; then
    echo "checks: --feature requires one or more test file paths" >&2
    exit 2
  fi
  vitest_files=()
  playwright_files=()
  need_db=0
  for p in "$@"; do
    case "$p" in
      tests/browser/*|*.spec.ts|*.spec.tsx)
        playwright_files+=("$p"); need_db=1 ;;
      tests/server/*)
        vitest_files+=("$p"); need_db=1 ;;
      *)
        vitest_files+=("$p") ;;
    esac
  done
  [ "$need_db" = 1 ] && step "database" bash scripts/db.sh up
  if [ "${#vitest_files[@]}" -gt 0 ]; then
    step "targeted rule and server tests" env TZ=UTC vitest run "${vitest_files[@]}"
  fi
  if [ "${#playwright_files[@]}" -gt 0 ]; then
    step "targeted browser tests" env TZ=UTC playwright test "${playwright_files[@]}"
  fi
  exit 0
fi

step "database" bash scripts/db.sh up
step "rule and server tests" env TZ=UTC vitest run
step "browser tests, phone and desktop" env TZ=UTC playwright test
step "screenshots, phone and desktop, light and dark" npm run -s test:look
step "dependency audit" npm audit --audit-level=moderate
