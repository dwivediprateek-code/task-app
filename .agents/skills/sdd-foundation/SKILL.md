---
name: sdd-foundation
description: Turn a frozen product spec into architecture, roadmap, feature specs, working project tooling and a private preview link. Use once after the spec is frozen and before the first feature is built, or when scripts/project-checks.sh is missing.
---

# Foundation

Requires `Status: Frozen` in `specs/product/spec.md`. If it isn't, stop and point to `spec-interview`.
Do part A, stop for one approval, then do all of part B yourself. Work on a `chore/foundation` branch.

## A. Buildable plan

Write these from the frozen spec. Leave out anything that doesn't apply.

- `specs/mission.md`: purpose, audience, stage, definition of done for v1
- `specs/tech-stack.md`: each choice with why, what was rejected, and a pinned version you have checked exists
- `specs/architecture.md`: system context, modules, dependency direction, where state lives, third-party boundaries, one Mermaid diagram
- `specs/conventions.md`: naming, folder layout, and error, logging and testing patterns, each with a good and a bad example
- `specs/glossary.md`: one name per concept, used the same in specs, code, database, API and UI
- `specs/risks.md`: risks and tech debt
- `specs/roadmap.md`: phases, naming every feature by its `NNN-slug` folder in build order
- `docs/adr/`: one ADR per one-way door in the decision log (`sdd-adr`)
- `specs/features/NNN-slug/requirements.md` for each roadmap item, `Status: Draft`
- `specs/traceability.md`: every R-NNN maps to a feature, or is marked Deferred
- `CHANGELOG.md`

**Feature 001 must be usable.** It is the smallest thing the owner can open and use on every device the product spec names, normally both phone and desktop. If it only works with a keyboard, or only by touch, it is cut wrong. Never leave a device for a later feature.

Send the owner the stack, the roadmap, the one-way doors and everything you need a yes for, in one message: installs outside the repo, accounts, anything paid, and whether to create a private GitHub repo. They can reply "go".

## B. Tooling, done by you

Verify each tool's current setup in its own docs.

1. Formatter, strict linter, strict type checking, test runner, architecture boundary check, secret scan and dependency audit.
2. Browser tests that run every user-facing test twice: at phone size with touch, and at desktop size with keyboard and mouse.
3. `scripts/project-checks.sh` runs all of them and exits non-zero on any failure. `scripts/check.sh` calls it.
4. Git hooks: a fast subset before commit, and a commit-message check for Conventional Commits with a `Spec: NNN` trailer on `feat/` branches. Block direct commits of product code to the main branch, because the spec gate only covers `feat/` branches.
5. CI that runs `bash scripts/check.sh`, the same command as local.
6. `.env.example` with every variable and no real values.
7. `t3.json`: add Dev (with `previewUrl` and `stopOnSettle`) and Test. Keep exactly one `runOnWorktreeCreate` script, because T3 Code runs only the first. Never put secrets in it.
8. **Preview link:** start the app, run `bash scripts/preview-link.sh on <port>`, and load the link it prints. Dev servers often reject unknown host names, so allow that host if needed. The link works on the owner's devices signed in to Tailscale, and is never public. Record the port and link in `docs/PREVIEW.md`.
9. If headless OpenCode runs need a command that `opencode.jsonc` denies, ask before loosening it.

Prove the checks work: make one deliberate failure per tool, see it fail, then revert it.

## C. Finish without handing back chores

Once part A is approved, do these yourself:

- merge `chore/foundation` into the main branch when the check is green
- import the actions into T3 Code with `t3_project_update`
- if they said yes to GitHub, create the private repo, push, and watch the first CI run
- for a password or login only they can give, use `request_secret` or give them the one link to approve

Then report the preview link, what the check covers and anything that isn't proven. End with: reply **next** to start the first feature.
