# 010 Offline and Home Screen: design

How the [plan](plan.md) meets the [requirements](requirements.md). No database change. Checked on this computer on 2026-12-16 against the installed versions: Vite 8.4.0 (build options are `build.rolldownOptions`, `rollupOptions` is a deprecated alias), `idb` 8.0.4, Playwright 1.65.1.

## Parts

| Part | File | Job |
|---|---|---|
| Device store | `src/web/data/device-store.ts` | The one door to the browser's database, with a memory fallback |
| Connection | `src/web/data/connection.ts` | Online or offline, for every screen, from `request.ts` |
| Unsent thoughts | `src/web/data/unsaved-thoughts.ts`, `unsaved.ts` | The queue, now kept in the device store |
| Saved copies | `src/web/data/saved-copies.ts` | Writes chosen query answers to the device store, and reads them back before the first screen |
| App version | `src/web/data/app-version.ts` | Registers the service worker, notices a new version, decides when to switch |
| Service worker | `src/web/service-worker/sw.ts`, built to `/sw.js` | Keeps one whole version of the app's files. Never touches `/api` |
| Build step | `vite.config.ts` (a small plugin of our own) | Builds `sw.js`, writes `version.json` and the list of files |
| Home Screen | `src/web/public/manifest.webmanifest`, PNG icons, `index.html` | Icon, name, opens without browser bars |
| Server | `src/server/http/build-server.ts`, `src/server/app-version.ts` | `taskapp-version` on every answer, `no-cache` on `sw.js` and the manifest |

`src/web/service-worker` may use only `src/shared`. It needs its own `tsconfig.sw.json` with the `WebWorker` library, added to `npm run typecheck`, and a dependency-cruiser rule.

## Device store

One IndexedDB database per copy of the app (the address includes the port, so preview and live never share), named `taskapp`, version 1, opened with `idb`:

| Store | Key | Holds |
|---|---|---|
| `thoughts` | `id` | `account`, `words`, `note`, `status` (`"waiting"` or `"refused"`), `addedAt` (milliseconds), `order` (a number: `addedAt` then `id` to break ties) |
| `copies` | `[account, key]` | `key` is the query key as JSON, `data`, `loadedAt` (milliseconds), `usedAt` |
| `meta` | name | `"account"`: `{ id, email, timeZone }`; `"today"`: the server's day; `"newestCopy"`: milliseconds |

- **Every later version must open version 1 and move `thoughts` across without loss** (AC-010.10). A test opens a database written by version 1 code. `copies` and `meta` may be emptied on upgrade.
- The interface (`DeviceStore`) is plain async functions, so the queue and saved copies are tested in Vitest with `createMemoryStore()`. Only the `idb` version touches the browser.
- If opening fails, or a write throws for any reason but a full disk, the app switches to the memory store for that page and says so (AC-010.8). On `QuotaExceededError` it deletes every copy, tries once more, then falls back.
- On start, `navigator.storage.persist()` is asked once where it exists. Its answer changes nothing on screen.

## Connection

`request.ts` is already the only place the browser talks to the server. After each request it tells `connection.ts`:

| What came back | Means |
|---|---|
| `fetch` threw, or no answer in 10 seconds | Connection problem |
| An answer without the `taskapp-version` header (a Wi-Fi sign-in page, Tailscale while the app is stopped) | Connection problem |
| 500 to 599 from the app | Connection problem |
| Any other answer from the app | Connected |

`connection.ts` holds `{ online, since }` with `useSyncExternalStore`, like the queue. The browser's `online` event and the page coming to the front each start a session check at once. The session check already runs every 60 seconds while visible (`useSession`), and is the only probe needed. `request` returns `{ ok: false, status: 0, code: "unreachable" }` for every connection problem, so screens keep one path.

## Unsent thoughts

`createUnsavedThoughts` keeps its shape and tests, and gains a `store`, a `lock` and a `channel`:

- **Add:** start the write to the store, and send only after it has finished. Showing doesn't wait for it, so the box still clears within 200 ms. If the write fails, the thought stays in memory and the app falls back (AC-010.8).
- **Send:** inside `navigator.locks.request("taskapp-send")`, read the oldest `waiting` thought for this page's account, send it, then delete it on "saved". One tab at a time, oldest first (AC-010.2). Where `navigator.locks` is missing, a tab sends alone.
- **Outcomes:** saved → delete. Connection problem → keep `waiting`, stop this round. Refused (any other 4xx except below) → `refused`, carry on with the next. 401 `signed_out` or 409 `other_account` → pause, as today.
- **Rounds start** when connection turns online, the page comes to the front, the browser says online, a thought is added, or "Try again" is used.
- **Other tabs** hear every change on `BroadcastChannel("taskapp-thoughts")` and re-read the store, so marks drop everywhere.
- **Remove** (refused only) asks, then deletes. Works offline.
- **Discard** deletes the signing-out account's thoughts from the device. Another account's, kept by another tab, stay and wait for that account (D-119). **For another account** deletes thoughts whose `account` isn't the new one, before anything of the new account shows.
- `waiting` in the snapshot counts waiting and refused; `refused` is a new count. "Start sorting" uses the server's list only.
- `beforeunload` asks only when thoughts are held in memory, or the box has text.

## Saved copies

Saved: the answers behind the main screens and the menu count, and pages opened. As query keys:

| Kept | Query keys |
|---|---|
| Always | `["session"]`, `["tasks", …]` lists, `["places", acc]`, `["settings", acc]`, `["projects", acc]`, `["resets", acc, "summary"]` |
| Last 50 by `usedAt` | `["task", acc, id]`, `["project", acc, id]`, `["thought", …]` notes |
| Never | the sort card, the weekly reset's view and steps, anything not listed |

The builder checks the real keys in `src/web/data/use-*.ts` and lists them in one array in `saved-copies.ts`, with a rule test that a key not in the list is never written.

- **Writing:** subscribe to the query cache; on a successful answer for a kept key and this page's account, write `{ data, loadedAt: dataUpdatedAt }`, at most once a second per key. Also write `meta.account`, `meta.today`, `meta.newestCopy`.
- **Reading:** `main.tsx` awaits `loadSavedCopies()` before the first render, giving up after 300 ms. It puts each copy into the query client with `setQueryData(key, data, { updatedAt: loadedAt })`, sets the page account from `meta.account`, and sets today. Queries then refresh as they do now, and an error keeps the saved data on screen, which is how TanStack Query already behaves.
- **Clearing (AC-010.7):** delete every copy and `meta.account` when sign-out is confirmed, the session check answers "signed out", another account signs in or up, or `newestCopy` is over 30 days old at start.
- **"As of":** the oldest `dataUpdatedAt` among the active queries of the screen, not counting `["session"]`, formatted with `meta.account.timeZone` and `meta.today`. Every signed-in screen keeps the account's settings loaded, so the zone is the account's even if Settings was never opened.

## Offline screens

- **The line:** `OfflineLine` in `AppLayout`, under the strip, `id="offline-line"`, `role="status"`, shown when `connection.online` is false.
- **Controls:** `Button` gains `needsConnection`. When offline it renders `aria-disabled="true"` and `aria-describedby="offline-line"`, swallows the click, and moves focus to the line. It stays focusable, so it is not `disabled`. Tick rows, place buttons, date fields, the project select, drag handles and the shortcut keys S and W get the same treatment. Task and project fields become `readOnly`. The shortcut switch and the Home Screen steps don't use it.
- **Sorting and the reset:** offline, their screens show one line and a link back to Ready instead of the card.
- **No saved copy:** the shared "nothing loaded yet" state says "Not saved on this device yet. Connect to open it." when offline, instead of AC-001.8's words.
- **Coming back:** when `online` turns true, invalidate active queries. Nothing typed is touched.
- **Signed out offline (AC-010.5, AC-010.7):** today's "unreachable" screen becomes the sign-in form with "You're offline. Connect to sign in." and its button `needsConnection`. The waiting notice reads the store. The session query keeps checking every 60 seconds.

## Service worker and versions

- **Build:** `vite.config.ts` adds `src/web/service-worker/sw.ts` as a second input, named `sw.js` at the top of `dist/web`. A small plugin of our own, in `generateBundle`, replaces `self.__APP_FILES__` in it with the list of every emitted file plus `/`, `/index.html`, the manifest and the icons, and writes `version.json`. The version is `TASKAPP_VERSION` if set, else the short commit and the build time, and is also `define`d into the page as `__APP_VERSION__`.
- **In the worker:** `install` caches every file into `taskapp-app-<version>`. `activate` deletes app caches except this one and the newest other one, then claims open tabs. `fetch`: `/api/*` and non-GET go straight to the network; a page navigation gets the cached `index.html`; other files come from this version's cache, then the kept older one (for a tab still on it), then the network.
- **Off switch:** if a release ever needs it, `sw.js` can be replaced by a worker that deletes its caches and unregisters itself. The address `/sw.js` and its scope `/` never change (ADR 0010).
- **Registration:** only in a built app (`import.meta.env.PROD`), after the first screen shows, with `updateViaCache: "none"`.
- **Noticing a new version:** every answer carries `taskapp-version`. When it differs from `__APP_VERSION__`, call `registration.update()`. A worker that finishes installing waits.
- **Switching (AC-010.10):** on start, and when the page comes to the front, if a worker is waiting (a worker that finishes installing while someone is using a clean tab waits for one of those, so no screen reloads under a reader, D-119): ask the other tabs on `BroadcastChannel("taskapp-tabs")` whether they hold anything unsaved, and wait 300 ms for answers. A tab is unsaved if the box has text, the queue is in memory, any field the person touched now differs from its value when they reached it, sorting shows Undo, `sorting`, `ticking`, `taskChanges`, `projectChanges`, `placeChanges`, `stepDrafts` or `resetChanges` report changes, or a dialog is open. If none, tell the worker to take over, and every tab that is itself clean reloads on `controllerchange`. Otherwise show "A new version is ready" with "Reload", including in a tab with unsaved work when another tab switches.
- **Server:** reads `dist/web/version.json` at start (`"dev"` if missing) and sends `taskapp-version` on every answer, including errors, files and 404s. `sw.js`, `version.json` and the manifest are sent with `cache-control: no-cache`. The CSP's `default-src 'self'` already allows the worker and the manifest; a test proves it.

## Home Screen

- `manifest.webmanifest`: `name` and `short_name` "Task app", `start_url` `/ready`, `scope` `/`, `display` `standalone`, `background_color` and `theme_color` `#ffffff`, icons 192 and 512 (`any`) and 512 (`maskable`, with the mark inside the middle 80%).
- `index.html`: `<link rel="manifest">`, `<link rel="apple-touch-icon" href="/icon-180.png">`, `<meta name="apple-mobile-web-app-title" content="Task app">`.
- PNGs are made once by `scripts/make-icons.ts`, which draws `icon.svg` full-bleed with Playwright's Chromium, and are committed. No new package.
- **Settings, "Add to Home Screen":** iPhone if the user agent says iPhone or iPad, Android if it says Android, otherwise the computer line. "You're using the Home Screen app" when `matchMedia("(display-mode: standalone)")` matches or `navigator.standalone` is true. Draft steps: iPhone "Tap Share, then Add to Home Screen". Android "Tap ⋮, then Add to Home screen, then Install". The words are checked on the owner's phones before validation passes.

## Words

| Where | Words |
|---|---|
| Beside the box | "1 thought waiting to send" / "2 thoughts waiting to send" |
| Unsorted, on a thought | "Waiting to send" |
| Refused, beside the box | "Not saved", "Try again", "Remove" |
| Remove, asking | "Remove this thought? It hasn't been saved anywhere else." "Remove" / "Keep it" |
| Top of the screen | "Offline. As of 10:42. You can still catch thoughts." |
| No saved copy | "Not saved on this device yet. Connect to open it." |
| Sorting / reset offline | "Sorting needs a connection." / "The weekly reset needs a connection." |
| Storage | "This browser can't keep unsent thoughts. Keep the app open until they're sent." |
| Sign-in offline | "You're offline. Connect to sign in." |
| Update | "A new version is ready" with "Reload" |
| Settings | "2 thoughts waiting to send", "1 thought not saved", "You're using the Home Screen app" |

All go in `src/shared/messages.ts` and pass the ruled-out words check.
