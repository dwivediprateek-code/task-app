# 008 Everyday running

Status: Implementing
Implements: N-003, N-004, N-005, N-007
Devices: phone, desktop

The exact limits and wording are in the [product spec](../../product/spec.md). This file says which part is built here and how we'll know it works.

## Story

As the owner, I want the real app always there at one address, so that I can rely on it and start counting weeks.

## Screens in this feature

No screen is new. This feature puts the existing screens of 001 to 007 at a live address, with the same speed and browser support those screens already have, and adds the commands that keep that copy running.

## Acceptance criteria

Each one a person can see is checked by touch on a phone, and by keyboard and mouse on a desktop. The commands are checked on this computer.

### AC-008.1 One lasting address

- **Given** the owner's phone and desktop on the private network
- **When** they open the live link at `https://prateek-ubuntu.tailbfa444.ts.net:10444`
- **Then** the app loads over HTTPS from its own database, separate from the preview
- **And** the live copy starts empty: no preview account, task, project or reset appears in it
- **And** signing in or out on the live copy leaves the preview signed in or out as it was, and the other way round
- **And** every other app's Tailscale link is the same before and after, compared with `bash scripts/preview-link.sh list`
- **And** the preview keeps its own address `https://prateek-ubuntu.tailbfa444.ts.net:10443`

### AC-008.2 It stays up

- **Given** the live app
- **When** the app crashes, its database stops unexpectedly, or the computer restarts
- **Then** the live app is back within one minute of the computer being ready, without anyone signing in to the computer
- **And** every account, task, project, reset and session saved before the crash is still there, and a change already saved is not lost
- **And** the app keeps trying while the database is not ready; its health answer is `200` only when the database answers, and `503` with a plain reason otherwise
- **And** the preview may be stopped or broken without stopping the live app, and the other way round

### AC-008.3 A copy before each change

- **Given** a new version ready to install
- **When** it is installed with the update command
- **Then** the live app is stopped, then a copy of the live database is made before any change, readable only by the owner, and checked by restoring it into a throwaway database and reading it
- **And** no save can happen between that copy and the switch to the new version
- **And** if the copy or its check fails, the old version is started again and its data is exactly as it was
- **And** the copy is made before every update, including one that only changes code
- **And** the last 10 checked copies are kept; pruning happens only after a version is healthy, and never removes the copy needed to go back
- **And** the command says where the copy is and when it was made, without printing a password or the database's contents

### AC-008.4 Going back

- **Given** a new version that fails to build, fails its database change, fails to start, or whose health check fails after it starts
- **When** the update command runs
- **Then** the previous version is running again with the data as it was, and the owner is told which version is live and what failed
- **And** any database change is rolled back with the copy before the previous version starts
- **And** only one update can run at a time; a second says an update is already running and changes nothing
- **And** on a first install there is no previous version: a failure leaves live stopped and says so
- **And** if going back itself fails, live stays stopped, and the message names the failure and the copy to use

### AC-008.5 Nothing tied to this computer

- **Given** a clean machine or container with Node, Docker, PostgreSQL and a copy of the app's installation folder
- **When** the app is started with different settings for its address, ports, database and installation folder
- **Then** it works with no change to the product code
- **And** every computer name, port, database, cookie name and installation folder is configuration or relative to that folder, never written into the product source
- **And** the app serves the built screens from inside its installation folder and takes migrations from the same release
- **And** a missing or wrong setting stops the app with one plain sentence, and never falls back to the preview or another copy
- **And** if a port or address is taken, it stops and says so, rather than choosing another one

### AC-008.6 One command each

- **Given** the owner at this computer
- **When** they start, stop, update or view the live app's logs
- **Then** each is one command run from the live installation, does only that job, and prints one plain sentence if it fails
- **And** starting the live app starts its database if needed, and says when the app is answering
- **And** starting an app that is already running, or stopping one that is stopped, succeeds without changing anything
- **And** stopping the live app stops the app but leaves its database and every saved record in place
- **And** the log command shows recent live lines from the system service and exits without following; it adds no settings or request data
- **And** the update command is AC-008.3 and AC-008.4, and is run by the owner or their agent rather than automatically

### AC-008.7 The owner's commands point at live

- **Given** the live app installed, and an account in its database
- **When** the owner runs the reset-link or remove-account command for a live email
- **Then** it uses the live database and prints a live address, never the preview's
- **And** it works whether the live app is running or stopped
- **And** removing an account changes only the live copy; a reset link opens on the live link and works only there
- **And** a missing email, unknown email or unavailable database gets the same one-sentence refusal as 007, with no stack trace and no secret printed

## Non-functional requirements

- The live copy lives in `/home/prateekdwivedi/taskapp-live`, with copies in `/home/prateekdwivedi/taskapp-live-backups`, its database in the Docker container `taskapp-live-db`, and its background service named `taskapp-live`. Host files are owned by the owner's user and readable only by that user; the database keeps its data in its own Docker volume, owned inside the container.
- The service is a systemd user unit with lingering enabled, so it starts at boot without anyone signing in and needs no sudo for start, stop, update or logs.
- The live app serves on `127.0.0.1:4320`, its database on `127.0.0.1:5545`, and its fixed Tailscale link on port `10444`. The preview keeps `127.0.0.1:4310`/`4311`, `127.0.0.1:5544` and port `10443`.
- The live app serves the built screens, not the development server. Updates copy a clean commit from the owner's `main` branch, build it, and run the project checks that need no browser before switching. Uncommitted work, feature branches and the preview are never deployed.
- The built screens follow the same serving rules the browser tests already prove: the HTML is never cached, its hashed assets may be cached, an unknown `/api` address returns 404, and the content security policy allows only the app's own scripts, styles and bundled font. Going back to an earlier build never leaves the browser asking for a deleted script.
- Backup and restore use the database container's own `pg_dump` and `pg_restore`, so no PostgreSQL client is installed on the host.
- The Tailscale mapping `10444 -> 127.0.0.1:4320` is registered once, after checking the port is unused; start, stop and update never change any Tailscale mapping.
- TLS ends at Tailscale, which forwards plain HTTP to `127.0.0.1:4320`. Secure, `__Host-` cookies stay on, and changes are accepted only from the live HTTPS address, never the preview address.
- Live credentials are split: the service's settings file holds only the accounts and product database passwords; a separate owner-only admin file holds the owner password and the database container's superuser password, and is loaded only by setup, update and the commands. Both files are uncommitted and readable only by the owner. The running service never receives the owner or superuser password.
- Logs go to the systemd journal, which rotates them. Database-down retries log at a bounded rate. The app never writes passwords, reset links, task words, notes or emails, raw database details or request bodies.
- Both copies may run at the same time, and neither changes the other's address, link, cookie name, database or files.
- The live app listens only on `127.0.0.1`; Tailscale carries the phone and desktop traffic.
- No new package is needed for this feature unless the plan names one and the owner approves it.
- The live release, service and backup layout is recorded in [ADR 0009](../../../docs/adr/0009-live-copy-releases.md).

## Out of scope

- Copies on another disk or service, and automatic hourly or nightly backups (D-042).
- Moving to a hosted server.
- Automatically deploying from CI, GitHub or a timer.
- Carrying preview data into the live copy.
- Monitoring, alerts and an uptime page outside the app.
- Changing, stopping or removing any other app's Tailscale link, container, port or cookie.
- Self-service account removal, export, email and the other parked duties (D-029).

## Open questions

None. The owner agreed to the machine-wide changes and the fixed live address `https://prateek-ubuntu.tailbfa444.ts.net:10444`.
