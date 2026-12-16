# Live copy

**Link:** https://prateek-ubuntu.tailbfa444.ts.net:10444

This is the real app, for real tasks. The preview is a separate copy with pretend data. The live copy starts empty.

It starts with this computer and comes back by itself after a crash or restart. You do not need to sign in to the computer to start it.

## Commands

Run these on this computer from `/home/prateekdwivedi/taskapp-live`:

```
./livectl start
./livectl stop
./livectl logs
./livectl update
./livectl password-link -- name@example.com
./livectl remove-account -- name@example.com
```

Each is one command and needs no sudo. `start` also starts the database if it is stopped and waits until the app answers. `stop` stops the app only; the database and every saved task stay. `logs` prints the recent app log without following it.

`password-link` and `remove-account` use the live database and live address. They work whether the live app is running or stopped. Removing an account still asks you to type its email, and cannot be undone.

## Updating

`./livectl update` copies the clean `main` branch into a new release folder, builds it, and checks it. Only then does it stop the app, make a copy of the live database, restore-check that copy, run any database changes, switch to the new release and check health. If anything fails, the previous release and its copy of the data are put back.

If the build or its checks fail, the output is in `/home/prateekdwivedi/taskapp-live/last-update.log`, readable only by you. The command says what failed and which version is live.

The last 10 checked database copies are kept in `/home/prateekdwivedi/taskapp-live-backups`, readable only by you. The current and previous release stay in `/home/prateekdwivedi/taskapp-live/releases`.

## What is on this computer

| Part | Where |
|---|---|
| Live copy, settings, releases, `livectl` | `/home/prateekdwivedi/taskapp-live` |
| Database copies | `/home/prateekdwivedi/taskapp-live-backups` |
| Database container and volume | `taskapp-live-db`, port `127.0.0.1:5545` |
| App | `127.0.0.1:4320` |
| Background service | systemd user unit `taskapp-live` |
| Private link | Tailscale HTTPS port `10444` to `127.0.0.1:4320` |

`runtime.env` holds only the accounts and product database passwords for the running app. `admin.env` holds the owner and superuser passwords and is loaded only by update and the owner commands. Both are readable only by you and are not in this repository.

## First install

The first install is:

```
bash scripts/live-install.sh
```

It creates the live database container and volume, writes the settings files and `livectl`, installs and enables the service, checks that Tailscale port `10444` is free and registers it once, then builds and starts the first release from `main`.

## Right now

The preview keeps its own link and data at https://prateek-ubuntu.tailbfa444.ts.net:10443. See [PREVIEW.md](PREVIEW.md).

## Off switch for offline files

If a release ever needs to stop using offline files, keep the worker at `/sw.js` with scope `/` and replace `src/web/service-worker/sw.ts` with a worker that deletes the `taskapp-app-` caches and unregisters itself. Ship it through the normal `livectl update` path. The address and scope never change (ADR 0010); stored thoughts stay on each device until sent, refused, removed or discarded.
