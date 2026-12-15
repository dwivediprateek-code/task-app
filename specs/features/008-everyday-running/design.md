# 008 Everyday running: design

This is the shape the [plan](plan.md) builds. It keeps the real copy separate from the preview and makes every change go through a copy first.

## Layout on this computer

```
/home/prateekdwivedi/taskapp-live/
  livectl                  stable command, 0700
  runtime.env              accounts/product passwords, 0600
  admin.env                owner/superuser passwords and source path, 0600
  current -> releases/<sha>/
  releases/<sha>/          one clean main commit, with node_modules and dist/web
  update.lock
/home/prateekdwivedi/taskapp-live-backups/
  <time>-<sha>.dump        0600, checked copies, last 10
~/.config/systemd/user/taskapp-live.service
```

The live database is the Docker container `taskapp-live-db`, using the volume `taskapp-live-db` and listening only on `127.0.0.1:5545`. The app listens only on `127.0.0.1:4320`.

The service is a **systemd user unit**. Lingering is already on for this user, so it starts at boot without a login and the commands need no sudo.

## Settings

`runtime.env` holds only what the running app needs:

```
APP_COPY=live
APP_PORT=4320
APP_ORIGINS=https://prateek-ubuntu.tailbfa444.ts.net:10444
DB_HOST=127.0.0.1
DB_PORT=5545
DB_NAME=taskapp_live
DB_ACCOUNTS_PASSWORD=...
DB_PRODUCT_PASSWORD=...
```

`admin.env` is loaded only by `livectl`, setup, update and the owner commands:

```
DB_OWNER_PASSWORD=...
DB_SUPERUSER_PASSWORD=...
LIVE_SOURCE=/home/prateekdwivedi/Code/task-app
```

Both files are made with `umask 077`; the backups are `0600`. `DB_OWNER_PASSWORD` becomes optional in `config.ts`, so the service starts without it. `connect(..., "owner")` says plainly when a command is run without the admin file.

The Tailscale mapping is one line, registered once: `10444 -> http://127.0.0.1:4320`. `scripts/live-link.sh` checks the port is unused first, and start, stop and update never call Tailscale.

## `livectl`

`livectl` is a copy of `scripts/live.sh` made at install. It prints one plain sentence on failure and uses an exclusive lock for update.

| Command | What it does |
|---|---|
| `livectl start` | Starts the database if needed, waits for it, starts the service, then waits for `GET /api/health` to answer `200`. Already running is success. |
| `livectl stop` | Stops the service only. The database and every record stay. Already stopped is success. |
| `livectl logs` | `journalctl --user -u taskapp-live -n ${LINES:-100} --no-pager`, then exits. |
| `livectl password-link -- email` | Runs 007's command with the live runtime and admin settings, so it uses database `5545` and prints the `10444` link. |
| `livectl remove-account -- email` | The same, for the remove command. |
| `livectl update` | Builds a release from main, then copies, checks and switches as below. |

## Update, in order

1. Take `update.lock`. If another update has it, say so and change nothing.
2. Find the clean commit on `main` in `LIVE_SOURCE`. Never use a worktree, a feature branch or uncommitted files.
3. Unpack that commit into `releases/<sha>.new`, run `npm ci`, the project checks that need no browser (format and lint, types, boundaries, secrets, ruled-out words) and `npm run build`. A failure here leaves the running app and database alone.
4. Stop `taskapp-live`. No save can now happen.
5. Make a custom-format copy of `taskapp_live` using the container's own `pg_dump`, into a `0600` file under the backup folder.
6. Restore that copy into a throwaway database in the same container and read it (accounts and table counts). If that fails, start the old release, remove the failed staging folder, and say so.
7. Run the new release's `migrate.ts` with the admin settings.
8. Move the `current` symlink to the new release. Start the service. Wait for health `200` with `"database":"connected"`.
9. If any step from 6 to 8 fails, stop the service, put `current` back, restore the copy over `taskapp_live`, start the old service, and say which step failed.
10. On success, keep the new release and the previous one for going back. Prune older releases. Prune checked backups to the last 10, never the newest one.
11. Release the lock.

The first install has no previous release. A failure leaves live stopped and names the backup and the failed step. It never falls back to preview.

The backup check creates and drops a `test_live_restore_...` database inside the live container. The real `taskapp_live` database is not touched until restore, and a restore drops and recreates it cleanly so policies and grants match the copied state.

## The web app in production

The live release runs the built `dist/web` through the existing Fastify server, not Vite. The existing cache rules apply: HTML `no-cache`, API answers `no-store`, unknown API paths 404. The release is immutable, and the `current` symlink switches in one step, so a browser never asks a new app for an old hashed asset.

## Live owner commands

`livectl password-link` and `livectl remove-account` call the current release's existing scripts with both live settings files exported. `scripts/password-link.sh` stops asking for the preview link when `APP_COPY=live`, and finds its own folder instead of requiring a git checkout, so it also works in `taskapp-live/current`.

## Tests

- Server tests use temporary live roots (`test_live_...`), test databases on the existing database container, and fake `systemctl`, `tailscale` and `journalctl` on `PATH` where the real one would touch the computer outside this repository.
- Backup/restore and update ordering are tested with real test databases, so the copy is proved to be readable and a failed health check is proved to roll back.
- The existing server and browser suites stay unchanged except the config test for the optional owner password.
- The first real install, service enable, Tailscale mapping, phone and desktop sign-in, crash/restart, update and rollback are checked by hand on the live copy; they are not part of `bash scripts/check.sh`.
