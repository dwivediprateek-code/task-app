# 008 Everyday running: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The layout, settings, commands and update order are in the [design](design.md). In short:

1. **The live copy is a release, not a checkout.** `main` is copied into an immutable release folder, built there, and selected by a `current` symlink. Going back is a symlink switch, not a rebuild.
2. **One stable command.** A copied `livectl` starts, stops, reads logs and updates the live copy without sudo, using a systemd user service with lingering already enabled.
3. **The live database is its own container.** It uses its own volume, port and settings, never the preview's.
4. **Stop, copy, check, change.** An update stops the app, copies the database, proves the copy readable, then changes and starts. Any failure puts the previous release and data back.
5. **Secrets are split.** The service sees only the accounts and product passwords. Setup, update and the owner commands load the owner and superuser secrets separately.
6. **No new package. No database migration for this feature.** The live database starts from the existing migrations.

## Alternatives rejected

- **Deploy from a git worktree or the live folder.** Uncommitted or feature-branch work could reach real tasks; a rebuild would also make rollback slower and fragile.
- **Run the live app from the same folder as the preview.** One mistake could point real use at pretend data, and a preview update could restart real use.
- **Stop Tailscale during `stop`.** The fixed link would disappear until it was set up again, and repeated link edits risk other apps.
- **An online backup while the app keeps writing.** Saves between the copy and the switch would be lost on rollback.
- **Trust only `pg_restore --list`.** It doesn't prove the database can be read with the roles and grants intact.
- **A system-wide service.** It needs sudo for routine start, stop and update, and contradicts the owner-only live folders.
- **Automatic deploy from CI or a timer.** Parked by D-042 and not needed for one owner.
- **Copy preview data.** Real use starts empty; preview data is pretend.

## Data and API changes

No database migration is added. The live database is the existing schema from migrations 0001 to 0008. Existing routes and answers are unchanged; `GET /api/health` already answers `503` when the database is unreachable and `200` when it is connected.

`DB_OWNER_PASSWORD` becomes optional in `config.ts`, because the live service must start without it; `connect(..., "owner")` says plainly when a command lacks it. The live runtime file supplies only the accounts and product passwords; the admin file supplies owner and superuser passwords.

The feature adds host-only pieces: `/home/prateekdwivedi/taskapp-live`, `/home/prateekdwivedi/taskapp-live-backups`, the Docker container and volume `taskapp-live-db`, the Tailscale mapping on `10444`, and the systemd user unit `taskapp-live.service`. Going back to the preview does not remove them; removing live data or the live copy needs the owner's explicit yes.

## Tasks

Each task is one small commit that leaves the check green. Write the test first where a test can run without the live machine.

- [x] 1. **Live settings and command paths** (AC-008.5, AC-008.7). `src/server/config.ts`, `src/server/db/connect.ts`, `scripts/password-link.sh`, `package.json` if a start script is needed. Tests: a runtime settings file without the owner password starts the app; an owner command without it says so; `password-link.sh` works from an installation folder and never asks for the preview link when `APP_COPY=live`.
- [x] 2. **The live link** (AC-008.1). `scripts/live-link.sh` with `show`, `on` and `off`, fixed to `10444 -> 127.0.0.1:4320`. Tests with a fake `tailscale` prove the right port, that an occupied port is refused, and that no other link is changed. The real link is registered once in task 9.
- [x] 3. **The live database and settings files** (AC-008.1, AC-008.2, AC-008.5). `scripts/live-db.sh` and the settings-file half of `scripts/live-install.sh`: create the test-named container and volume, roles and `taskapp_live` database, and write `runtime.env` and `admin.env` with `0600` under `0700` folders. Tests use a throwaway container name and delete it and its volume afterwards; permissions and secrets are checked.
- [x] 4. **The stable command: start, stop and logs** (AC-008.2, AC-008.6). `scripts/live.sh` and the systemd user unit template. Tests with fake `systemctl` and `journalctl` on `PATH`: start and stop are idempotent, start checks health, logs print recent lines and exit, and every failure prints one plain sentence.
- [x] 5. **Backup and restore** (AC-008.3, AC-008.4). Backup, check, restore and prune in `scripts/live.sh`, using the container's own `pg_dump`/`pg_restore`. Tests on a test database: a copy restores into a throwaway database and reads back, a failed or unreadable copy changes nothing, restore replaces the database cleanly, files are owner-only, and pruning keeps 10 and never the newest.
- [x] 6. **Update and rollback** (AC-008.3, AC-008.4). The release build/switch half of `scripts/live.sh`: lock, clean `main` commit, build the release, stop, copy, check, migrate, switch, health, rollback and prune. Tests with a temporary live root, test database and fake `systemctl`: a good update switches; a failed build leaves the old app; a failed health check restores the old release and data; a second update is refused; a first-install failure leaves live stopped.
- [x] 7. **Live owner commands** (AC-008.7). `livectl password-link` and `livectl remove-account`, using the live runtime and admin settings. Tests with a live test root and test database: the reset link uses the live address and database, remove-account changes only the live copy, both work with the service stopped, and the 007 refusal wording remains.
- [x] 8. **Install, docs and records** (AC-008.1 to AC-008.7). `scripts/live-install.sh`, `docs/LIVE.md`, `specs/architecture.md`, `CHANGELOG.md`, `AGENTS.md`, `specs/traceability.md`, `specs/risks.md`, `specs/glossary.md`. The install command is tested in a test root with fake systemd and Tailscale, then the real one is run in task 9.
- [ ] 9. **Install and use the live copy** (AC-008.1, AC-008.2, AC-008.6). Run the real installer, register `10444`, start the service, and check an empty database. Stop and start it, stop the database to see recovery, reboot-safe settings, then check `livectl update` with no changes and one deliberate rollback. Open the live link on phone and desktop, and update the owner docs with the live address. This task changes this computer; stop if any port, container or link is already taken, or if sudo is required.

## Test strategy

Browser tests stay on the preview set-ups; the live copy is checked by command tests and, for the first install, by hand on the owner's phone and desktop.

| Criterion | Automated | Phone and desktop |
|---|---|---|
| AC-008.1 | `live-link` tests; database/settings tests | Open the live link signed out, sign in, compare other links |
| AC-008.2 | health tests; fake-systemd start/stop tests; backup/restore tests | Crash/restart and reboot checks by hand |
| AC-008.3 | backup, check, restore and prune tests; update tests | No screen; commands only |
| AC-008.4 | update/rollback tests with a test database | No screen; commands only |
| AC-008.5 | alternate-settings and fake-container tests | Live link opens from the installation |
| AC-008.6 | fake systemd and journal tests; idempotency | Commands only |
| AC-008.7 | live test-root command tests | Reset link and removal by hand on a throwaway live account |

The existing rule, server and browser suites must pass unchanged, except the config test needed for the optional owner password.

## Risks and stop points

| Risk | What we do |
|---|---|
| **An update loses real tasks, or a rollback restores the wrong copy** | Stop before copying, check the copy by restoring it, restore it on any failure, and test both success and failure on test databases before touching live. Never test restore on real live data. |
| The live copy points at preview data or the preview link | Split settings, separate container and database, live address fixed separately, and compare all Tailscale links before and after. |
| Another app's link, port or container is touched | Use only `taskapp-` names and scripts; check `10444`, `4320`, `5545`, `taskapp-live-db` and `taskapp-live` before creating. Stop and ask if any is taken. |
| A user service doesn't start at boot | Verify lingering and `systemctl --user is-enabled`; if the computer's setup cannot do it without sudo, stop and ask. |
| Backup or restore depends on a host PostgreSQL client | Use the container's own `pg_dump` and `pg_restore`; stop if the container tools are missing. |
| An update needs npm or Docker network access | Build before stopping the live app; if install or build fails, leave the old version running and report the missing network. |
| The live app is left full of benchmark or test accounts | First install starts empty and only command tests use `test_...` databases; validation uses one throwaway live account and removes it. |

Stop and ask when:

- any port, container, volume or Tailscale link named in the design is already taken
- a command needs sudo
- the systemd user service cannot be enabled with lingering
- a test would need a non-`test_` database or the real live account
- the design's update order, backup format or service model has to change
- a new package is wanted
- anything would touch another app's link, port, container or cookie
- the spec doesn't say what the owner should see
