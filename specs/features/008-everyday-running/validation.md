# 008 Everyday running: validation

Status: Validated
Validated on: 2026-12-15
Commit: 436f0fd

The live copy serves release `b8e0580` (the test-only commit `436f0fd` after it adds no product change). Screenshots and command logs from this run are in `/tmp/opencode/008`.

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-008.1 One lasting address | `tests/server/live-link.test.ts` (fixed `10444 -> 127.0.0.1:4320`, occupied port refused, other links untouched, `off` removes only live); `tests/server/live-db.test.ts` (own `taskapp-live-db` container and volume, roles, split owner-only settings); `tests/server/live-install.test.ts` (layout, unit, link, first release); `tests/server/config.test.ts`; browser suite for origin and cookie rules | Pass |
| AC-008.2 It stays up | `tests/server/build-server.test.ts` (`/api/health` 200 connected, 503 unreachable); `tests/server/main.test.ts` (binds only `127.0.0.1`); `tests/server/live-db.test.ts` (database container, re-running setup keeps data/secrets); `tests/server/live-commands.test.ts` (idempotent start/stop, logs exit); `tests/server/live-install.test.ts` (unit and installed DB); live stop/start, DB stop/recovery, app kill/restart and health checks | Pass |
| AC-008.3 A copy before each change | `tests/server/live-backup.test.ts` (copy made, checked by restoring into a throwaway database, owner-only `0600`, corrupt copy refused, valid copy of different data refused, stale restore-check DB swept, restore replaces cleanly, pruning keeps 10 and newest); `tests/server/live-update.test.ts` (builds/runs browser-free checks, stops, copies, checks, migrates, switches, keeps previous release); live update took and checked a copy before switching | Pass |
| AC-008.4 Going back | `tests/server/live-update.test.ts` (failed build, failed browser-free check and failed stop leave old release/data untouched; health failure restores previous release and data; failed first install leaves live stopped; failed going back names failure and copy; second update refused by lock); live forced health-failure rollback restored previous release, service active/healthy and removed bad release | Pass |
| AC-008.5 Nothing tied to this computer | `tests/server/config.test.ts` (runtime starts without owner password; missing `APP_ORIGINS` refused instead of falling back to preview; wrong setting names setting without value; owner command without admin password refuses plainly); `tests/server/main.test.ts` (missing/wrong settings one sentence, no stack trace; taken port one sentence; loopback-only); `tests/server/live-db.test.ts` and `live-install.test.ts` (alternate root/port/origin/container/unit; no secret printed; installed `livectl` uses its own folder without `LIVE_ROOT`); `tests/server/live-commands.test.ts` (update before install is one sentence); alternate-settings start check on this computer | Pass |
| AC-008.6 One command each | `tests/server/live-commands.test.ts` (start/stop/logs one command, repeated calls safe, one-sentence failure; installed `livectl` wrapper); live `livectl start`, `stop`, `logs` run on this computer (logs prints recent lines and exits) | Pass |
| AC-008.7 The owner's commands point at live | `tests/server/live-owner-commands.test.ts` (reset link uses live DB/address while service stopped; remove changes only live and keeps 007 wording; unavailable DB one plain refusal); `tests/server/commands.test.ts` (link command from any folder skips preview link for live; refusals); `tests/server/config.test.ts`; live `livectl password-link`, reset link use, `livectl remove-account` and removed-account sign-in refusal | Pass |
| Logs and files hold no secret, task word, note or email | `tests/server/logs.test.ts` (all routes and 500s); `tests/server/live-db.test.ts` (setup does not print secrets; split files); `tests/server/live-backup.test.ts` and `live-update.test.ts` (commands do not print passwords/contents; build log is `0600`); live `livectl logs` grep found none of the test emails, task word, link secret or password names; live files and backups `0700`/`0600` | Pass |
| The existing screens and data still work | The full browser suite on phone, phone-android, desktop and desktop-firefox; the full rule and server suites; live smoke journey through Ready, Unsorted, sign-in, reset password, settings, remove account and service/database recovery | Pass |

Output of `bash scripts/check.sh`:

```
spec-gate: ok (008-everyday-running is Validated)
  ok    format and lint
  ok    types
  ok    boundaries
  ok    secrets
  ok    ruled-out words
  ok    database
  ok    rule and server tests
  ok    browser tests, phone and desktop
  ok    dependency audit
check: ok
```

## Device checks

Driven with Playwright Chromium against the live copy at `https://prateek-ubuntu.tailbfa444.ts.net:10444`: iPhone 15 size `393 × 852` with touch only for the phone, sideways `852 × 393`, and `1280 × 720` with keyboard and mouse for the desktop. The preview at `https://prateek-ubuntu.tailbfa444.ts.net:10443` stayed separate. Throwaway live and preview accounts were removed after the checks; the live copy is empty again. Screenshots are in `/tmp/opencode/008`.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-008.1 One lasting address | Phone, touch | Open live `/sign-in` over HTTPS; create the first account; see empty Ready and empty Unsorted; check sideways | `live-phone-sign-in.png`, `live-phone-ready-empty.png`, `live-phone-unsorted.png`, `live-phone-landscape-signin.png`, `live-phone-landscape-ready.png`, `live-phone-landscape-unsorted-empty.png` | Pass. HTTPS live link loads from its own empty database; first account lands on Ready, Unsorted says "No thoughts yet. Type one above."; landscape sideways overflow measured `0` px |
| AC-008.1 One lasting address | Desktop, keyboard and mouse | Open live link; sign in to live account; open preview in same browser; sign in/create preview account; sign out preview then live; check other side stays signed in | `live-desktop-sign-in.png`, `live-desktop-unsorted.png`, `isolation-preview-still-signed-out.png`, `isolation-preview-signed-in.png`, `isolation-live-after-preview-signout.png`, `isolation-preview-after-live-signout.png`; `report2.json` | Pass. Live cookie is `__Host-taskapp-live`, preview cookie `__Host-taskapp-preview`; one signed in does not sign in the other; signing out preview leaves live signed in and the other way round. Preview link still answers 200 and other Tailscale links are unchanged |
| AC-008.2 It stays up | Phone, touch | Catch "Live thought survives"; run `livectl stop` then `livectl start`; reload phone | `live-phone-after-restart.png`; full log `/tmp/opencode/008/full-final.log` | Pass. Phone stays signed in and still shows "Live thought survives" after service restart. Killing the live app process had systemd restart it in 3 seconds with health 200 |
| AC-008.2 It stays up | Desktop, keyboard and mouse | Stop the live database container while signed in; reload desktop; run `livectl start`; reload | `live-desktop-after-db-stop.png`; `/tmp/opencode/008/ops.log` | Pass. `/api/health` answered `503 {"database":"unreachable"}` while DB was stopped; preview stayed 200; `livectl start` started DB/app back, health 200, thought still present. Service is `enabled` and user `Linger=yes` |
| AC-008.3 A copy before each change | This computer, command | Live update to new release; inspect output, backup folder, owner-only modes; automated migration-delete-and-rollback test | `/tmp/opencode/008/deploy-final.log`; `live-update.test.ts` "good update..."; `live-backup.test.ts` | Pass. Update printed the `0600` copy path with timestamp before switching (`20261215T113037915774807Z-b8e0580...dump`); copy was restore-checked before migration/switch. 008 adds no migration, so migration-change rollback was proved on a `test_` database, not real live data |
| AC-008.4 Going back | This computer, command | Run update whose new version starts but fails health; inspect exit, release symlink, service, health and backups; lock test | `/tmp/opencode/008/update-fail.log`; `/tmp/opencode/008/ops.log` | Pass. Forced health failure exited 1 with "the new version did not answer; kept abd5440... and its data"; previous release active and health 200; bad release removed; backup kept. Second update under lock said "an update is already running" and changed nothing. Automated tests cover failed build/check/stop, first-install failure and failed rollback copy message |
| AC-008.5 Nothing tied to this computer | This computer, command | Start a test copy with other settings (`APP_PORT=4398`, alternate origin/DB port/dummy credentials) from this installation folder; automated alternative-root/container/unit and error checks | `/tmp/opencode/008/alt-server.log`; `npx vitest run tests/server/config.test.ts tests/server/main.test.ts tests/server/live-db.test.ts tests/server/live-install.test.ts` | Pass. Alternate port served the built screens and returned `503 {"database":"unreachable"}`; missing/wrong settings and taken port each print one plain sentence with no stack; missing `APP_ORIGINS` is refused and never defaults to preview; installed `livectl` finds its own folder |
| AC-008.6 One command each | This computer, command | `livectl start`, `stop`, `logs`, repeated `start`; check start when DB stopped; missing settings/update before install error cases | `/tmp/opencode/008/ops.log`, `/tmp/opencode/008/ops-stopped.log`; `live-commands.test.ts` | Pass. Each is one command with no sudo; stop leaves DB/data; start starts DB if needed and prints "answering at https://...:10444"; repeated start succeeds; logs prints recent journal lines and exits; errors are one plain sentence |
| AC-008.7 The owner's commands point at live | This computer, command | Run `livectl password-link -- <live email>`, open reset link on phone/desktop, save new password; run `livectl remove-account -- <live email>`; sign-in attempt after removal; run commands while live stopped | `live-phone-reset-link.png`, `live-desktop-reset-ready.png`, `live-phone-removed.png`, `live-desktop-removed.png`, `live-phone-after-remove-signin.png`, `live-desktop-removed-signin-error.png`; `report.json`, `report2.json`, `/tmp/opencode/008/ops-stopped.log` | Pass. Output says `Copy: live`, link starts `https://...:10444/new-password#`, secret leaves address bar; link works on phone/desktop and lands Ready; remove warns, asks for email, says `Account removed.`; removed account sign-in says "That email and password don't match."; preview account stayed intact until separately removed; commands work with service stopped and unavailable DB gives one refusal |

## Still works

- `bash scripts/check.sh` ran every rule and server test and every browser test of 001 to 007 on phone, phone-android, desktop and desktop-firefox; all pass after the review fixes.
- By hand on the live copy: empty start, sign up, Ready, catch a thought, see it in Unsorted, service stop/start and database stop/recovery, live reset link on phone and desktop, save a new password, remove the account, see sign-in on both open devices, and verify the preview copy and its session stayed separate.
- The live link serves the built production screens from the release folder, with HTML `no-cache`, API `no-store`, CSP allowing only self, and unknown `/api` path 404; preview link `10443` still answered 200 throughout.

## Independent review

Primary reviewer `antigravity` / `gemini-4-neon` could not be started in this OpenCode session: there is no `delegate_task`/orchestrator tool and the subagent runner reported `Model "antigravity/gemini-4-neon" is not available`. Per `docs/sdd/models.md`, the backup reviewer `opencode-go/glm-5.3-flash` ran instead on the branch diff against `main`. Because this feature touches PII and deleting data, the Gemini review is still outstanding.

Also fixed during validation before the review result:

- Missing or wrong settings and an occupied port printed Node stack traces: `src/server/main.ts` now prints one plain sentence; `APP_ORIGINS` no longer falls back to the preview's local address; tests in `config.test.ts` and `main.test.ts`.
- Live updates now run the browser-free project checks (`lint`, `types`, `boundaries`, `secrets`, ruled-out words) before stopping live, and only update from `main`; tests in `live-update.test.ts`.
- Update failure messages name the live release or say no previous version; failed rollback names the backup; first-install failure names the backup.

GLM-5.3-Flash found no blocking defect; all confirmed findings were fixed with tests first:

| Finding | What was done |
|---|---|
| Restore dropped the live database before proving the replacement restore | `do_restore` now keeps the old database under a temporary name, moves the restore-checked database into place, reverts on failure, and only then drops the old one; restore test passes with live connections open |
| Installed `livectl` hardcoded `/home/prateekdwivedi/taskapp-live` | `live.sh` defaults `LIVE_ROOT` to its own folder and `LIVE_BACKUPS` to `${LIVE_ROOT}-backups`, exports them to update, and `live-db`/`live-install`/`live-update` defaults follow the root; new test runs the installed wrapper from another folder with no `LIVE_ROOT` |
| No service start-rate limit could spam the journal forever | Added `StartLimitIntervalSec=30` and `StartLimitBurst=10` to the unit template; assertion added to install test; live unit refreshed and restarted |
| `livectl update` before install gave a shell error | Added "the live app is not installed" guard and test |
| Failed update build/check output was discarded | Output now captured in owner-only `last-update.log` (`0600`), failure sentence names it and which release is live; docs updated; test asserts path and mode |
| Leftover `test_live_restore_*` databases could keep PII after a crash | Sweep at start of backup-check/restore; test leaves one and confirms it is removed |
| Dead `LIVE_KEEP_BACKUP` escape hatch | Wired from `live-update.sh` to prune so the just-made backup is explicitly kept |
| `curl` assumed without a plain missing-tool message | Added plain `curl is not installed` check beside docker |
| Failed backup check left deleted path in variable; stale `.stage-*` not swept | Backup variable cleared after removal; stale stages swept under update lock |
| Test gaps: valid mismatched dump, stop failure, `.env` dependency, wrapper hop, DB-down owner command | Added tests in `live-backup.test.ts`, `live-update.test.ts`, `config.test.ts`, `live-commands.test.ts`, `live-owner-commands.test.ts` |

## For the owner to try

The live app is running at https://prateek-ubuntu.tailbfa444.ts.net:10444 and starts empty. The preview stays separate at https://prateek-ubuntu.tailbfa444.ts.net:10443.

1. **Phone:** Open the live link, create your real account, type a thought in "What's on your mind?" and tap "Add"; it appears under Unsorted (1).
2. **Desktop:** Sign in to the same live account and open the preview link in another tab (or sign in there as a preview account). The two stay signed in or out separately and neither shows the other's thought.
3. **Phone or desktop:** On this computer run `/home/prateekdwivedi/taskapp-live/livectl password-link -- <your live email>`, open the printed link, and save a new password. You land on Ready; the old password no longer works.
4. **This computer:** Run `cd /home/prateekdwivedi/taskapp-live && ./livectl stop`, then `./livectl start`; the live link answers again and your account and thought are still there.
5. **Phone or desktop:** After a reboot (when you are ready to try it), open the live link without signing in to the computer; it should answer with your saved data. After merge I will move live to `main` with `./livectl update`.

## Not verified

- **A real phone and iOS Safari.** Device checks used Chromium with an iPhone 15 viewport and touch emulation, not the owner's actual handset. A real screen reader and a real password manager were not tried.
- **A full computer reboot.** Lingering is on, the unit is enabled, a killed app process restarted in 3 seconds, and database loss/recovery was exercised, but the machine itself was not rebooted.
- **The final updater moving live to merged `main`.** The live copy was moved to the validated branch release with the previous operator; the final updater refuses anything except `main` and its browser-free checks, lock, rollback and clean-main rule were verified by tests on temporary release roots and a `test_` database. `livectl update` from `main` happens after merge.
- **A real failed rollback or corrupt backup on live.** Those paths were tested with temporary live roots, fake systemd hooks and `test_` databases; real live data was not subjected to restore or corruption trials, as the plan requires.
- **Live backup pruning at 10 copies.** Pruning (keep 10, never newest/active) is covered by tests with 12 copies; live currently holds 9 owner-only backups, so pruning has not yet run on live.
- **Gemini 4 Neon independent review.** It was unavailable in this harness; only the GLM-5.3-Flash backup reviewer ran, so a Gemini review of this PII/deletion feature is still outstanding.
