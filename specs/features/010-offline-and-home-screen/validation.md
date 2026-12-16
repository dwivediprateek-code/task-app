# 010 Offline and Home Screen: validation

Status: Validated. The owner was asked to try the Home Screen steps on their iPhone before replying, and accepted the feature with "merge" on 2026-12-16.
Validated on: 2026-12-16
Commit: 243ac95

Validated by Claude Opus 5.5, with independent reviews by Gemini 4 Neon and GLM 5.3 Flash (both, because the feature touches sign-in and personal data). Screenshots from this run are in the session scratchpad, `shots/`.

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-010.1 Catch offline | `src/web/data/unsaved-thoughts.test.ts` (shows at once, waits for its write, same ID kept once); `src/web/data/device-store.test.ts`; `tests/browser/offline-store.spec.ts` (database opened at start, survives a reload and saves once, "a thought is on the device even when the tab is closed straight after catching it"); `tests/browser/thoughts.spec.ts` "AC-010.1 a thought caught offline waits on the device, then saves once"; `tests/browser/offline-thoughts.spec.ts` first test; `tests/browser/whole-journey.spec.ts` "offline with 2,000 tasks" (caught within 200 ms) | Pass |
| AC-010.2 Send once, in order | `unsaved-thoughts.test.ts` (order, one tab at a time, a lost answer kept once, every trigger wakes the queue, a wake-up during a failing send retries at once); `tests/browser/offline-tabs.spec.ts` (two tabs, a send cut halfway); `tests/server/task-routes.test.ts` (a repeated ID is kept once); `offline-thoughts.spec.ts` first test; the 2,000-task journey | Pass |
| AC-010.3 Waiting and refused thoughts are visible | `tests/browser/offline-thoughts.spec.ts` (Ready, Unsorted and a task page; Not saved with Try again; Remove asks and works offline; Settings counts; "Start sorting counts only thoughts the server has, on Ready and Unsorted"); `unsaved-thoughts.test.ts` (refused, Try again, Remove) | Pass |
| AC-010.4 Signing out | `tests/browser/offline-accounts.spec.ts` (asks first and discards on request; offline says still signed in and keeps every thought until Try again); `tests/browser/offline-copies.spec.ts` "signing out removes every saved copy and the saved account"; `unsaved-thoughts.test.ts` (discard removes only the signing-out account's thoughts) | Pass |
| AC-010.5 Session ended, or another account | `offline-accounts.spec.ts` (notice never names the account and the same account sends; another account and sign-up remove first; new-password links for the same and another account; offline form usable within 60 seconds; sign-in and sign-up go offline in place and recover); `tests/browser/accounts.spec.ts` "AC-010.5 with no connection and no saved account…"; `tests/browser/change-password.spec.ts` "AC-007.1 … keeps its waiting thought"; `tests/browser/other-account.spec.ts` | Pass |
| AC-010.6 Read offline | `tests/browser/offline-screens.spec.ts` (17 tests: every screen's line and unavailable controls, time zone and day, never-loaded screens, reconnect keeps typed words); `tests/browser/offline-copies.spec.ts` (Ready, Unsorted, a task and a project after a reload; a cleared project taken); `tests/browser/offline-worker.spec.ts` (opens /ready and a deep link offline from scratch, and with `Vary: Origin`); `tests/browser/keeping-up.spec.ts`; `tests/browser/sorting.spec.ts`; `src/web/data/saved-copies.test.ts`; the 2,000-task journey (Ready offline within 1 second) | Pass |
| AC-010.7 Saved copies stay private | `saved-copies.test.ts` (another account never loads, 30-day drop, switch written at once, another tab's sign-out, a tab left on another account never clears); `offline-copies.spec.ts` (sign-out, another account, 31 days shows sign-in offline) | Pass |
| AC-010.8 The device can't keep data | `device-store.test.ts` (full disk clears copies first, stays full falls back to memory, a too-big copy never demotes thoughts, refused database runs on memory); `offline-store.spec.ts` "with IndexedDB blocked…"; `offline-thoughts.spec.ts` (storage warning once until sent) | Pass |
| AC-010.9 Home Screen | `tests/browser/offline-home.spec.ts` (manifest, icons at size, steps per device, "You're using the Home Screen app"); `offline-worker.spec.ts` (opens offline from scratch) | Pass in the browser. Real phones: owner to check |
| AC-010.10 Updates | `tests/browser/offline-update-worker.spec.ts` (clean tab switches whole on return to front; text in the box, a second tab with text and a task page with a typed change each show "A new version is ready"); `tests/server/build-server.test.ts` (version on every answer, worker files never cached); `task-routes.test.ts` (an older thought body accepted once); `device-store.test.ts` (version 1 opened under a later upgrade loses nothing) | Pass |

Output of `bash scripts/check.sh` on 243ac95, clean tree:

```
spec-gate: ok (010-offline-and-home-screen is Implementing)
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

The check took five runs during validation; each failure was looked at:

1. Clean on the branch as handed over.
2. 13 browser failures after the first review fixes: the cross-tab sign-out fix had changed AC-001.12, and sending after sign-out turned the sign-in form offline. Fixed by pausing sending once the server says signed out, and one session check when a sign-in form turns offline.
3. A comment used a ruled-out word. Reworded.
4. Clean.
5. Clean, after the two walkthrough fixes below.

## Device checks

Two ways. First, the browser tests above on all four set-ups: iPhone 15 (WebKit, touch), Pixel 7 (Chromium, touch), desktop Chrome and desktop Firefox (keyboard and mouse); the worker tests on iPhone 15 and desktop Chrome. Second, a walk through the preview link `https://prateek-ubuntu.tailbfa444.ts.net:10443`, serving 243ac95 as a built app with its worker, as a first-time user with a fresh pretend account, on iPhone 15 upright and sideways (WebKit, touch), Pixel 7 (Chromium, touch) and desktop Chrome at 1280 × 800 (keyboard and mouse). Offline means the browser's own offline switch, so the worker really answers. T3's own browser can't open on this computer (it needs a one-time `sudo` setup), so the walk used Playwright directly.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-010.1 | Phone, touch | Sign up, go offline, tap the box, type, Enter | `phone-03-ready-offline-waiting.png`, `android-03-…` | Pass. Box clears, Unsorted (1), "1 thought waiting to send" |
| AC-010.1 | Desktop, keyboard and mouse | Same | `desktop-03-ready-offline-waiting.png` | Pass |
| AC-010.2 | Phone, touch | Reconnect, open Unsorted | `phone-10-sent-after-reconnect.png`, `phone-sideways-10-…` | Pass. The thought appears once, the mark is gone |
| AC-010.2 | Desktop, keyboard and mouse | Same | `desktop-10-sent-after-reconnect.png` | Pass |
| AC-010.3 | Phone, touch | Unsorted offline; Settings offline | `phone-04-unsorted-waiting.png`, `phone-07-settings-offline.png` | Pass. First in Unsorted with "Waiting to send"; Settings gives the count |
| AC-010.3 | Desktop, keyboard and mouse | Same | `desktop-04-…`, `desktop-07-…` | Pass |
| AC-010.4 | Phone, touch | Offline with a waiting thought: Sign out, Sign out and discard, reconnect, Try again | `phone-11-sign-out-question.png`, `phone-11b-sign-out-offline.png` | Pass. Asks first; offline says "You're still signed in. Couldn't reach the server."; Try again signs out |
| AC-010.4 | Desktop, keyboard and mouse | Same | `desktop-11-…`, `desktop-11b-sign-out-offline.png` | Pass |
| AC-010.5 | Phone, touch | Signed out, go offline | `phone-12-sign-in-offline.png` | Pass. "You're offline. Connect to sign in." and Sign in can't be sent |
| AC-010.5 | Desktop, keyboard and mouse | Same | `desktop-12-sign-in-offline.png` | Pass. The waiting notice and account switches are in the tests |
| AC-010.6 | Phone, touch | Reopen /ready offline from scratch; /sort; Settings; a never-loaded /trash | `phone-05-reopened-offline.png`, `phone-06-sorting-offline.png`, `phone-09-never-loaded-offline.png` | Pass. "Offline. As of 15:23. You can still catch thoughts."; "Sorting needs a connection"; "Not saved on this device yet. Connect to open it." with the box kept |
| AC-010.6 | Desktop, keyboard and mouse | Same | `desktop-05-…`, `desktop-06-…`, `desktop-09-…` | First walk found a blank page offline in Chrome (below). Fixed in `364f97d`; now passes |
| AC-010.7 | Phone, touch | Tests on iPhone 15 and Pixel 7 | `offline-copies.spec.ts` | Pass |
| AC-010.7 | Desktop, keyboard and mouse | Tests on desktop Chrome and Firefox | `offline-copies.spec.ts` | Pass |
| AC-010.8 | Phone, touch | Tests with storage blocked | `offline-store.spec.ts`, `offline-thoughts.spec.ts` | Pass |
| AC-010.8 | Desktop, keyboard and mouse | Same | Same | Pass |
| AC-010.9 | Phone, touch | Settings, Add to Home Screen | `phone-08-settings-home-screen.png`, `android-08-…` | Pass for the steps shown: iPhone gets the Share steps, Android "Tap ⋮, then Add to Home screen, then Install" |
| AC-010.9 | Desktop, keyboard and mouse | Same | `desktop-08-settings-home-screen.png` | Pass. "Chrome and Edge on a computer can install it from the address bar" |
| AC-010.10 | Phone, touch | Tests on iPhone 15 | `offline-update-worker.spec.ts` | Pass |
| AC-010.10 | Desktop, keyboard and mouse | Tests on desktop Chrome | `offline-update-worker.spec.ts` | Pass |
| AC-010.9 | Owner's iPhone, Safari, then the Home Screen icon | Add to Home Screen, open with flight mode on, catch, reconnect | Owner's reply | Accepted by the owner |
| AC-010.9 | Android phone, Chrome, then the icon | Same steps | | Owner to check, if an Android phone is to hand |

Found by the walk, not by the review or the tests:

- **Blank page offline in Chrome.** The preview's server sends `Vary: Origin` on the app files, and the worker's lookups then missed. The tests' server didn't send it. Fixed in `364f97d` by ignoring `Vary` in the worker's own cache, with a test that sends `Vary: Origin` and failed on Chrome before the fix.
- **A thought lost when the page closed straight after catching it** (3 of 6 tries in Chrome). The device write waited behind the previous one. Fixed in `243ac95`: it starts at once and asks the browser to commit it. The new test failed 12 of 80 runs before and 0 of 80 after.
- The first walk's sign-out step on iPhone was a script fault: the script's block didn't catch WebKit's retry, so the thought was really sent (it is in the database) and sign-out rightly didn't ask. The walk now catches offline.

Found after the merge, by GitHub's check and by running the check in UTC under load:

- **A first-time iPhone visitor could see "A new version is ready" while signing up.** On a first visit WebKit can report the first worker as in control before its "installed" event arrives, so the app took the first install for an update, and the half-typed sign-up form made it ask for a reload. Fixed: only a tab already run by an earlier version has an update. The update test failed 7 of 140 times on the phone under load before, and 200 of 200 passed after.
- **A signed-out tab could try one more send before the screen paused it.** If that send failed, the sign-in form turned offline until the next minute's check. Each send now checks the server's last answer first. The change-password test failed 9 of 60 times in Firefox under load before, and 60 of 60 passed after.
- Two test faults, not app faults: the offline line test took the account's zone from the computer (it passed in India, failed in UTC), and the S-and-W test cut the connection while sign-up's loads were still answering. Both fixed in the tests.

## Still works

- The whole check above runs every earlier feature's tests on all four set-ups: 001 to 009, including the 2,000-task journeys and the weekly reset across two browsers.
- On the preview walk: sign-up, Ready, Unsorted, Settings with places, and sign-out, on all four set-ups.
- AC-001.7's "Not saved" and AC-001.8's "may be out of date" are replaced for connection problems, as the spec says; their tests were updated with the spec, not loosened.

## Independent review

Gemini 4 Neon (`thought_level` high), then GLM 5.3 Flash as a second reviewer, with no edits. Both had the branch, `main`, `requirements.md`, `plan.md` and `design.md`. Each finding was confirmed here before it was fixed, test first. Full list in D-119.

| Finding | Severity | Done |
|---|---|---|
| A task page dropped a place or project cleared on another device | Should fix | Fixed in `ede2a8e` with a browser test |
| "Start sorting" on Ready counted thoughts the server didn't have | Should fix | Fixed in `ede2a8e` |
| Sign-in, sign-up and new-password forms didn't go offline in place | Should fix | Fixed in `ede2a8e`; Try again on a new-password link stays usable (AC-007.6) |
| A send failing while a wake-up arrived waited up to a minute | Should fix | Fixed in `a8b14cb` |
| A saved copy too big for a full disk made the device stop keeping thoughts | Should fix | Fixed in `a8b14cb` |
| Sign-out in one tab let another tab write the old account's copies back; a tab left on another account could clear the new account's | Should fix | Fixed in `a8b14cb` with a channel between tabs |
| A switch of account was saved a second late; a slow start could show a saved account after the server said signed out | Should fix | Fixed in `a8b14cb` |
| Sign-out deleted another account's waiting thoughts | Should fix | Fixed in `a8b14cb`; only the signing-out account's thoughts go |
| The offline line used the device's time zone until Settings was opened | Minor | Fixed in `ede2a8e` |
| Typed changes outside the box and sorting's Undo didn't stop an update; a clean tab could reload under someone reading it; a dirty tab wasn't told after another switched, and couldn't reach old files | Should fix | Fixed in `a997b8e` |
| A non-quota storage error keeps the page on memory until reload | Minor | Left (D-119) |
| Future database versions need `blocking` handling | Minor | Left, noted for the first version 2 (risks) |
| Tapping an offline Settings list on a phone may still open its picker | Minor | Left; owner's phone check |

## For the owner to try

Preview: https://prateek-ubuntu.tailbfa444.ts.net:10443 (pretend data)

1. **Phone (iPhone):** open the link in Safari, sign up, then More, Settings, and follow "Add to Home Screen". Check the menu words match and the icon says "Task app".
2. **Phone:** turn on flight mode, open the app from the icon, catch a thought. It should say "1 thought waiting to send" and the offline line.
3. **Phone:** turn flight mode off and bring the app back to the front. Within a few seconds the thought is in Unsorted once and the line is gone.
4. **Desktop:** turn off Wi-Fi, reload Ready. It opens from the saved copy with "Offline. As of …".
5. **Desktop:** still offline, catch a thought, then More, Settings, Sign out. It asks first, then says you're still signed in.

## Not verified

- **Real phones and the Home Screen icon (AC-010.9).** The menu wording, opening without browser bars, and offline from the icon on a real iPhone and Android phone. Browser tests cover the manifest, steps and offline opening; risk 7 stays open until the owner checks.
- **Ready within 1 second on the owner's phone** (N-001). Measured on this computer only.
- **Tapping an offline `<select>` in Settings** on a real phone.
- **T3's own browser and the live copy.** The walk used Playwright; `livectl update` hasn't been run with this version.
- **A real future version change on a real phone.** Version switching is tested on two built versions in Chrome and WebKit, not across days on a handset.
