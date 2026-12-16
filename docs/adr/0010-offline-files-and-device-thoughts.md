# 0010 The offline files have one fixed address, and thoughts on the device are carried forward

- **Status:** Accepted
- **Date:** 2026-12-16
- **Decided by:** Owner accepted the recommendation (feature 010 plan, Q1 "go", D-118)
- **Reversibility:** One-way door

## Context

Feature 010 lets the app open from the Home Screen with no connection, and keeps thoughts on the device until they're sent. Both outlive any one release. A phone keeps the browser's offline worker and its stored thoughts until it's told otherwise, and it may sit offline for days on an old version.

## Decision

- The app's offline worker is served at `/sw.js` with scope `/`, and neither ever changes. It never answers `/api` and never holds account data.
- A replacement `sw.js` that deletes its caches and unregisters itself is the off switch, if a release ever needs it.
- The device database `taskapp` keeps a `thoughts` store from version 1. Every later version must open it and carry those thoughts forward without loss. Saved copies of screens may be dropped and loaded again.
- The server keeps accepting the thought body (`id`, `words`, `note`) that older versions send.

## Alternatives rejected

- **No offline app files, only the thought queue.** Simpler, but the Home Screen icon couldn't open with no connection (AC-010.9).
- **A worker address per version, or moving it later.** Phones would keep the old worker running beside, or instead of, the new one.
- **Letting a new version reset the device database.** An update is exactly when thoughts caught offline are being sent, so it would lose them.

## Consequences

Easier: the app opens anywhere, and an update never costs a thought. Harder: every later release must keep `/sw.js`, its scope and the stored thoughts working, and test an upgrade from version 1. Moving to a hosted address (ADR 0006) starts a fresh worker and database there, so devices must have no unsent thoughts before the move. Revisit if the app becomes a native app.
