# Architecture

## The picture

```mermaid
flowchart LR
  P[Phone browser] -->|HTTPS| T[Tailscale on this computer]
  D[Desktop browser] -->|HTTPS| T
  T -->|127.0.0.1 only| S[Server program]
  S -->|product role, one account at a time| DB[(PostgreSQL)]
  S -->|accounts role| DB
  C[Owner's commands] --> DB
  P -.-> Q1[(Unsent thoughts on the phone)]
  D -.-> Q2[(Unsent thoughts on the desktop)]
```

One server program sends the screens and answers their requests. There are no other services and no message queue. The only outside party is Tailscale, which carries the traffic.

## Parts of the code

| Folder | Holds | May use |
|---|---|---|
| `src/shared` | Message shapes, and pure rules such as order, due words, stuck and reset weeks | Nothing else of ours |
| `src/server/db` | Connections, roles, table types | `shared` |
| `src/server/features/<area>` | One area each: accounts, tasks, places, projects, resets, reset-steps. `place-changes` holds deleting a place and moving its tasks; `project-changes` holds requests that touch projects and tasks together; `reset-steps` holds the weekly reset's routes, view and steps | `shared`, `server/db`. `tasks` may call `places` and `projects`, and `resets` only to record the first week; `place-changes` may call `places` and `tasks`; `project-changes` may call `projects` and `tasks`; `reset-steps` may call `resets`, `tasks`, `projects` and `project-changes`, never the other way round |
| `src/server/config.ts`, `main.ts` | Reads the settings, starts the server | Anything in `server` |
| `src/server/http` | Building the server, sign-in check, security headers, errors | `shared`, `server/features`, `server/db` |
| `src/server/commands` | Reset link, remove account, copy the database | `server/features`, `server/db` |
| `src/web/ui` | Buttons, fields, and the rows shared by more than one screen. `tokens.css` is the only stylesheet with raw colours, corner sizes and font sizes, light and dark | `shared` |
| `src/web/data` | Requests to the server, lists, unsent thoughts, the sort card, ticks, projects, the "What's next" queue, the account's day, the date fields and the weekly reset | `shared` |
| `src/web/features/<area>` | Screens | `shared`, `web/ui`, `web/data` |
| `src/web/service-worker` | The worker at `/sw.js`, scope `/`, keeping one whole version of the app's files for offline opening. It never answers `/api` | `shared` only |
| `src/web/app` | Menu, addresses, shortcuts | Everything in `web` |
| `migrations` | Numbered SQL files | |

`web` and `server` never import each other. One server area never reaches into another's tables, and calls its functions instead. A tool checks this on every commit.

## Where state lives

| State | Place |
|---|---|
| Everything that matters | PostgreSQL |
| Unsent thoughts, last loaded lists | The device, kept apart by account (feature 010) |
| Light or dark | The device, in `localStorage["taskapp-theme"]`, for every account on it. No key means follow the device. Signing out leaves it (feature 011) |
| The app's files for offline opening | Cache Storage, one cache per whole version, no account data (ADR 0010) |
| A half-filled card | Memory only. Leaving asks first |
| Stuck, overdue, coming back, order, counts | Worked out when shown, never stored |
| The day it is, and the account's time zone | The server works it out and sends it with every answer (`taskapp-today`); the browser keeps it for the screens |
| A tick's five seconds, and a filed card's undo | Memory only, until the next change or leaving |
| Which projects Ready has asked "What's next?" about | Memory only, for that visit of Ready |
| A reset's progress, its fixed items for steps 4 and 5, the first week sorted in, dismissed weeks, reset day changes, last looks | PostgreSQL |
| Which reset this device is showing, so its ending appears | Memory only, until the page is reloaded |
| Which stuck projects step 3 skipped | Memory only, for that visit of the step |
| What happened to the last answer, with Open | Memory only, until the next answer or leaving the reset |

## How accounts are kept apart (R-002)

1. Every product table has `account_id` and a database rule: a row is visible only if it belongs to the account named for this request. If no account is named, nothing is visible.
2. The server does all product work through one function that opens a transaction, names the account, then runs. Nothing else can get a product connection.
3. Links between records include the account, for example (`account_id`, `project_id`), so a task can't point at someone else's project.
4. Three database roles. **Owner** changes tables and is the only one that makes reset links or removes accounts. **Accounts** handles sign-in and can't read tasks. It may add a new account's places, but not read them, so both are saved together; it may change only an account's password hash, time zone and `updated_at`, never its email; it can read and delete reset links and count failed tries. **Product** handles tasks and can't read password hashes, reset links or failed tries. Neither working role owns tables or can switch the rules off.
5. Tests try every route from a second account. A new route with no such test fails the check.

## Sign-in

A random 256-bit token sits in a cookie that scripts can't read, and only its hash is stored. Every change must come from the app's own address, checked by the server against a list in its settings.

Tabs share one cookie, so each page also says which account it was opened for. If the browser has since signed in to another, the server refuses and does nothing.

- Signing in, changing the password, using a reset link and removing an account all lock the account's row, so whichever comes second sees what the first did. A sign-in starts a session only if the password hash it checked is still the stored one.
- Failed tries for signing in and for changing the password are counted separately in PostgreSQL before the password is checked, so tries sent at the same moment can't pass the limit of 10 in 15 minutes. They are stored as a hash of the email or account, never in readable form.
- A reset link's 256-bit secret sits after `#`, which browsers never send; the page moves it into that tab's `sessionStorage` and out of the address bar before the router starts. Only its hash is stored, one per account. A newer link replaces it; setting a password ends every earlier session and both kinds of pause. Only the owner role can make a link or remove an account.
- A check that finds no session never clears the cookie: one already on its way from another tab must not wipe a new sign-in. Only signing out clears it.

## Sharing this computer with other apps

Browsers treat `computer:443` and `computer:10443` as the same site for some things. So:

- **Cookie names are unique** to each copy of the app: `__Host-taskapp-live`, `__Host-taskapp-preview`.
- **Never send HSTS or `Clear-Site-Data`.** Both act on the whole computer name, and could break or sign you out of the other apps. The helmet package turns HSTS on by default, so a test proves ours is off.
- **The browser's own "same site" protection isn't enough**, because the other apps count as the same site. That's why the server checks the address itself.

## Two separate copies

| | Preview | Live |
|---|---|---|
| For | Trying features, with pretend tasks | Real use |
| App | `127.0.0.1:4310` screens, `4311` server | `127.0.0.1:4320` |
| Database | Container `taskapp-dev-db`, `127.0.0.1:5544` | Container `taskapp-live-db`, `127.0.0.1:5545` |
| Link | Tailscale port `10443` | Fixed Tailscale port `10444` |
| Started by | T3 Code's Dev button | systemd user service `taskapp-live` |

Tests use throwaway databases named `test_…` and refuse to run against any other name. All six ports, with 4330 for tests, were free on 2026-12-13. If one is taken, the app stops with a message and never moves to another.

## The live copy

The live copy lives in `/home/prateekdwivedi/taskapp-live`, with `livectl` for start, stop, logs, update and the owner commands. Releases are clean commits of `main` unpacked under `releases/<sha>` and selected by a `current` symlink. Updates build first, then stop the app, copy the database to `/home/prateekdwivedi/taskapp-live-backups`, restore-check the copy in a throwaway database, migrate, switch the symlink and health-check; any failure restores the previous release and data. The last 10 checked copies are kept owner-only.

The service is a systemd user unit with lingering enabled. Its settings file has only the accounts and product database passwords; a separate owner-only admin file has the owner and superuser passwords for update and commands. The fixed Tailscale mapping on `10444` is registered once by `scripts/live-link.sh`.

The live database uses the container's own `pg_dump` and `pg_restore`, so moving the app does not need a host PostgreSQL client. The [live copy guide](../docs/LIVE.md) lists the commands for the owner.

## Time and clean-up

- Moments are in UTC, and days are worked out in the account's time zone. A due date or a "bring back on" day is a plain day, with no time and no time zone, and compares as text.
- The server sends the day it is with every task and project answer, so a device set to another time zone never decides which day it is.
- "Bring back on" for a Later task is applied when that account's lists are next loaded. It gives the same result however often it runs, and works if the computer was off that day. A Later project's tasks wait for the project instead.
- At server start and once a day, the server removes Trash older than 30 days in small batches. Old sessions, failed tries over an hour old and reset links past their hour are removed at start and every hour.

## Offline files and versions

Every server answer carries `taskapp-version`, read once at start from `dist/web/version.json` (`"dev"` when missing). `/sw.js`, `/version.json` and the manifest are sent `no-cache`. The worker stays at `/sw.js` with scope `/` (ADR 0010), serves only its own version's cache, and never answers `/api`. A newer answer tells a page to update the worker; a clean tab switches to the new version as a whole when it comes back to the front, while a tab with typed or unsaved work shows "A new version is ready" with Reload. The worker's off switch is a release that deletes its caches and unregisters; see [LIVE.md](../docs/LIVE.md).

## The look

`src/web/public/theme.js` runs in `<head>`, without `defer`, and sets light or dark before the first paint, so no screen flashes the other mode. `src/web/data/theme.ts` does the same once the app is running, and follows the switch and the device. Both know the storage key and the two browser bar colours, so a change to either goes in both.

The full check guards the look in three ways:

- "look tokens" and "look tokens, strict" fail on a raw colour, corner size or font size in any stylesheet but `tokens.css` (`scripts/check-tokens.mjs` and `scripts/check-look.ts`).
- `src/web/ui/contrast.test.ts` works out text contrast from `tokens.css`, on each background and place colour, in light and dark.
- `npm run test:look` compares five screens, on a phone and a desktop, in light and dark, with the pictures in `tests/browser/look-baselines/`. The browser runs inside the Playwright Docker image, locally and in CI, so both draw the same pixels. A changed picture needs the owner's yes, recorded in the feature's `validation.md`.

## Changes sent by a device

- A new record carries an ID made on the device, so sending it twice creates one.
- An edit sends only the fields that changed.
- A change of state is one request with everything that goes with it, saved together or not at all.
- Changes to existing tasks and projects take turns within an account, through one database lock (from feature 004). Other accounts never wait.
- A project made by a card carries an ID made once, so a retry with the same name makes one project, and Undo can remove it.
- A change of state also carries its own ID. A repeat isn't done twice, and undo is refused if something else has changed the task since.

## Moving it later (N-005)

Address, ports, database and folders come from configuration. A move means copying the database, setting those values and starting the program. The address changes too, so people sign in again and re-add the Home Screen icon (ADR 0006).
