# 010 Offline and Home Screen: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The parts, storage, words and lifecycle are in the [design](design.md). In short:

1. **Thoughts go to the device first.** Every caught thought is written to the browser's own database (with `idb`, already installed) before it's sent. One tab sends at a time, oldest first, using the browser's lock. The server's existing "same ID once" rule (ADR 0004) makes a repeat harmless.
2. **One place decides "offline".** `request.ts` already carries every request. It now reports connection problems (no answer, a page that isn't ours, a server error) to one small store that every screen reads.
3. **Screens open from what they last loaded.** Chosen query answers are written to the device as they arrive, and put back into the query client before the first screen draws. Offline, a line says "As of", and controls that need the server stay focusable but do nothing.
4. **A small service worker of our own** keeps one whole version of the app's files. It never touches `/api`. A new version waits until no tab has anything unsaved, then every clean tab reloads together.
5. **The Home Screen** needs a manifest, PNG icons made once from the current icon, and steps in Settings.

No database change and no new package.

## Alternatives rejected

- **The usual PWA plugin and Workbox.** About 300 packages and four security warnings for one small file (D-048).
- **TanStack Query's persister packages.** Two new packages, and they write the whole cache as one value on every change, which is slow with 2,000 tasks and can't keep the last 50 pages apart from the lists.
- **`localStorage`.** Small, blocks the page while writing, and two tabs can overwrite each other (tech stack).
- **Ask the network first when opening.** Dead Wi-Fi would hold the screen for 10 seconds, against N-001's 1 second (D-114).
- **Background Sync.** Not in Safari or Firefox, so iPhones would still need everything here.
- **Each tab sends its own thoughts.** Two tabs could send out of order (D-113).
- **Switching versions at once with `skipWaiting` on install.** A tab mid-typing would be running old code against new files.

## Data and API changes

- **No database change.**
- **Every answer** carries `taskapp-version`, read from `dist/web/version.json` at start (`"dev"` when missing). `sw.js`, `version.json` and the manifest are `no-cache`.
- **`POST` of a thought keeps its exact body** (`id`, `words`, `note`). A server test fixes that shape, so a phone that was offline across an update still sends (AC-010.10).
- **The device's database** `taskapp` version 1 is new. Its `thoughts` store must be carried forward by every later version (ADR 0010). Going back to before this feature: ship a `sw.js` that deletes its caches and unregisters (the off switch in the design). The device's database is then unused and harmless.

## Tasks

Each task is one small commit that leaves the check green. Write the test first. Browser tests run on all four set-ups unless a task says otherwise.

- [x] 1. **Test set-up and the built preview.** `playwright.config.ts`: `serviceWorkers: "block"` by default, so earlier tests don't change. `tests/browser/offline.ts`: helpers to allow the worker, cut and restore the connection with `context.setOffline`, and wait for the worker. `scripts/dev.sh --built`: `vite build --watch` and `vite preview` on 4310 with the same proxy and allowed host, so the owner can try offline on the preview link. Update `docs/PREVIEW.md`.
- [x] 2. **Device store** (AC-010.1, AC-010.8). `device-store.ts`: the interface, `createMemoryStore`, the `idb` version, the fallback and the full-disk rule. Vitest: the memory store's behaviour, the order rule. Browser test: a thought written by the `idb` store survives a reload; with IndexedDB blocked by an init script, the app runs on the memory store.
- [ ] 3. **Version header and connection** (AC-010.6). `src/server/app-version.ts`, `build-server.ts`, `connection.ts`, `request.ts`. Server tests: the header on an API answer, an error, a file, a 404 and the screen; `no-cache` on `sw.js` and the manifest; the CSP still allows them. Vitest for `connection.ts`: each row of the design's table, using a fake `fetch`.
- [ ] 4. **The queue on the device** (AC-010.1, AC-010.2). `unsaved-thoughts.ts` and `unsaved.ts` as in the design. Vitest with the memory store, a fake lock and a fake channel: written before sent, oldest first, a connection problem stops the round and keeps it waiting, a refused one is skipped, two "tabs" sharing one store send each once, a drop mid-send then a resend, every start trigger, `discard`, another account. All of today's tests keep passing, changed only where AC-001.7's "Not saved" becomes "Waiting to send".
- [ ] 5. **Seeing waiting and refused thoughts** (AC-010.3, AC-010.8). `unsaved-strip.tsx`, `unsorted.tsx`, `settings.tsx`, `app-layout.tsx` (`beforeunload` only for memory). Browser tests: catch offline on Ready, Unsorted and a task page; the line, the mark, the count; reload offline and they're still there; reconnect and each is in Unsorted once; a refused one (made with `page.route` returning 400) with "Try again" and "Remove", Remove asks and works offline; Settings wording; the storage warning once per open. `thoughts.spec.ts` may change where it checks AC-001.7's words.
- [ ] 6. **Two tabs and a dropped send** (AC-010.2). Browser tests: two pages in one context catch offline, reconnect, each thought arrives once and in order (checked through the API), marks drop in both; the connection cut while a send is under way (`page.route` that waits, then `setOffline`); sending starts within 5 seconds of reconnecting.
- [ ] 7. **Signing in, out and switching** (AC-010.4, AC-010.5). `app.tsx`, `sign-in.tsx`, `sign-up.tsx`, `new-password.tsx`, `settings.tsx`. Browser tests: sign out with thoughts and discard, nothing left in the store; sign out offline says still signed in and keeps everything; session ended with thoughts, same account sends them, another account and sign-up remove them first and never show them; a new-password link for the same and for another account; the notice never shows the email; offline sign-in form recovers within 60 seconds. `session-swap.spec.ts` and `other-account.spec.ts` may change only where AC-001.12's count now comes from the shared store.
- [ ] 8. **Saved copies** (AC-010.6, AC-010.7). `saved-copies.ts`, `main.tsx`, `query-client.ts`. Vitest: the kept keys, never a sort or reset key, the last 50 pages, the 30-day rule, clearing for another account. Browser tests: load Ready, Unsorted, a task and a project, go offline, reload, each shows its copy; sign out and every copy is gone from the store; another account sees none of the first's; a copy dated 31 days ago is dropped at start.
- [ ] 9. **Offline screens** (AC-010.6). `offline-line.tsx` in `web/ui`, `button.tsx` `needsConnection`, and each mutating control in `features/`. Browser tests, one per screen (Ready, Unsorted, a task, Projects, a project, With others, Later, Coming back, Done, Trash, More, Settings): the line and its time in the account's zone with the day when not today; each control is announced unavailable, still reachable by Tab, and sends no request when used (checked by counting non-GET requests); fields are read-only; the shortcut switch still works; sorting and the reset show their line; a screen never loaded says "Not saved on this device yet" and keeps the box; reconnect removes the line and keeps typed words; `expectAccessible()` on each.
- [ ] 10. **Service worker** (AC-010.6, AC-010.9). `src/web/service-worker/sw.ts`, `tsconfig.sw.json`, the `vite.config.ts` plugin, registration in `app-version.ts`, dependency-cruiser rule, `package.json` typecheck. Browser tests on phone, desktop and phone-android (Firefox leaves these out through `testIgnore` on its project for files named `*-worker.spec.ts`, since Biome refuses skipped tests. Playwright's Firefox doesn't serve a worker's page offline, checked on 2026-12-16): first visit, go offline, open `/ready` and a deep link from scratch, the app shows its copies; `/api` is never answered by the worker.
- [ ] 11. **Updates** (AC-010.10). `app-version.ts`, the update line in `AppLayout`. `tests/browser/server.ts` gains a test-only way to serve a second version (a different `version.json`, header and `sw.js`). Browser tests on the same three set-ups: a clean tab switches when it comes back to the front; a tab with text in the box, or a second tab with text, shows "A new version is ready" instead; Reload works; a tab never mixes versions (the page's `__APP_VERSION__` matches the files it loads); waiting thoughts written before the switch are sent after it. Vitest: the store's version 1 thoughts open under a later upgrade function.
- [ ] 12. **Home Screen** (AC-010.9). `manifest.webmanifest`, `scripts/make-icons.ts` and the PNGs it makes, `index.html`, the Settings section. Browser tests: the manifest's fields and each icon load; Settings shows the iPhone steps on "phone", Android on "phone-android", the computer line on desktop; "You're using the Home Screen app" when the page is emulated as standalone.
- [ ] 13. **Speed, the contract and everything together.** Extend `whole-journey.spec.ts`: 2,000 tasks, load Ready, go offline, reopen from scratch, Ready within 1 second, catch within 200 ms, reconnect, it's saved once. Server test: the thought body from before this feature is still accepted. Update `CHANGELOG.md`, `specs/architecture.md` (the service worker folder and what it may use, where state lives, the version header), `specs/risks.md` (risk 7 and the "no offline catching" line), `docs/LIVE.md` (the off switch), and the [glossary](../../glossary.md) if a new name appears.

## Test strategy

| Criterion | Rule and server tests | Browser tests |
|---|---|---|
| AC-010.1 | Queue writes before sending | Catch offline on several screens, reload, still there |
| AC-010.2 | Order, one sender, refused skipped, triggers | Two tabs, cut mid-send, 5 seconds after reconnect |
| AC-010.3 | Counts | Line, mark, count, Settings, Remove, Start sorting |
| AC-010.4 | Discard empties the store | Sign out online and offline |
| AC-010.5 | Another account empties the store | Same account, another, sign-up, new-password link, offline recovery |
| AC-010.6 | Connection table, kept keys | Every screen offline, controls, no copy, reconnect |
| AC-010.7 | Clearing rules, 30 days | Store empty after each clearing event |
| AC-010.8 | Memory fallback, full disk | IndexedDB blocked |
| AC-010.9 | Manifest fields | Icons, Settings per device, standalone wording; real phones in validation |
| AC-010.10 | Version 1 thoughts survive an upgrade, old thought body accepted | Clean switch, unsaved blocks it, Reload, thoughts across a switch |

"Phone" taps and "desktop" uses the keyboard and mouse, as in `app-test.ts`. Every new screen state gets `expectAccessible()`. Tests that need the worker opt in with the helper from task 1; Firefox runs every other offline test, using the saved copies and the queue with the worker blocked. Installing to the Home Screen can't be automated and is checked on the owner's iPhone and an Android phone during `sdd-validate`.

## Risks and stop points

Stop and ask if:

- **A new package looks necessary,** for example a fake IndexedDB for Vitest. The plan avoids it by testing the `idb` store in the browser.
- **An earlier feature's test has to change** beyond AC-001.7's "Not saved" for connection problems, AC-001.8's notice when offline, and AC-001.12's count. Those three changes are approved (D-112, D-113).
- **The service worker would need to answer `/api`,** cache account data, or move from `/sw.js` or scope `/`. That breaks ADR 0010.
- **Blocking workers in Playwright changes an earlier test's result.**
- **The live update (`livectl update`)** would need a change beyond serving the new files. It shouldn't.
- **The 200 ms or 1 second limits** can't be met on the test set-ups.

Known risks:

- **iPhone may clear the site's storage** if the app isn't used for weeks outside the Home Screen. Accepted (risk 7).
- **A bad worker is sticky.** A broken `sw.js` would keep serving old files on a phone until it checks for a new one. The off switch, `no-cache` and `updateViaCache: "none"` limit this to the next open with a connection.
- **Safari and the Home Screen app may keep separate storage.** Out of scope, and noted in the Settings steps if the owner's iPhone shows it.
