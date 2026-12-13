#!/usr/bin/env bash
# The single check command. People, agents, hooks and CI all run this.
# Stack checks (format, lint, types, tests, boundaries, secrets, audit) belong in
# scripts/project-checks.sh, which the sdd-foundation skill writes for the chosen stack.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

bash scripts/spec-gate.sh

if [ -f scripts/project-checks.sh ]; then
  bash scripts/project-checks.sh
  echo "check: ok"
  exit 0
fi

branch="${GITHUB_HEAD_REF:-$(git symbolic-ref --quiet --short HEAD || true)}"
if [[ "$branch" == feat/* ]]; then
  echo "check: FAIL: scripts/project-checks.sh is missing. Run the sdd-foundation skill before building features" >&2
  exit 1
fi
echo "check: spec gate only. No lint, type or test checks exist yet (sdd-foundation adds them)"
