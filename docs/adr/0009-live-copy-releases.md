# 0009 The live copy runs from versioned releases

- **Status:** Accepted
- **Date:** 2026-12-15
- **Decided by:** Owner accepted the recommendation (D-096)
- **Reversibility:** Costly

## Context

Feature 008 starts real use. The live copy must survive restarts, stay apart from the preview, and never lose tasks while a version is installed. The owner has one computer, its user already has lingering enabled, and no one logs in to start the app.

## Decision

The live app runs from immutable release folders under `/home/prateekdwivedi/taskapp-live`, selected by a `current` symlink. A systemd user unit named `taskapp-live` starts it at boot and restarts it after a crash. Its database is its own Docker container and volume, `taskapp-live-db`, on `127.0.0.1:5545`; the app listens on `127.0.0.1:4320`.

`livectl update` builds a clean `main` commit in a new release, stops the app, makes and verifies a database copy, runs migrations, switches the symlink and health-checks the result. Any failure switches back and restores the copy. The last 10 owner-only copies are kept; the previous release stays available for going back.

## Alternatives rejected

- **Run from a git checkout and rebuild on rollback.** A rebuild can fail while live is down, and uncommitted or feature work could reach real tasks.
- **Update in place in the same folder.** There is no previous version to switch back to.
- **A system-wide service.** It needs sudo for routine start, stop and update, and weakens the owner-only boundary.
- **An online backup while the app keeps writing.** A save between the copy and the switch would be lost on rollback.
- **Trust only a dump listing.** It doesn't prove roles, grants and policies restore correctly.

## Consequences

Easier: real use survives reboots, rollback is a symlink switch, and a bad update is caught before the owner sees it. Harder: there is an extra release folder, Docker container and systemd unit to keep, and each update needs space for a release and a database copy. Revisit if the app moves to a hosted server or if updates become frequent enough that manual one-command updates stop fitting.
