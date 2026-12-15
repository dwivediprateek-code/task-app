# 009 Places and settings: validation

Status: Validated
Validated on: 2026-12-15
Commit: ca7ac6a

Built by Gemini 4 Neon (D-103). Validated by Claude Opus 5.5, with the independent review by GLM 5.3 Flash. Screenshots from this run are in the session scratchpad, `shots/`.

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-009.1 See and add places | `src/shared/places.test.ts`; `tests/server/place-routes.test.ts` (limits, 8 most, repeat with the same ID, another account's ID); `tests/browser/places-settings.spec.ts` "AC-009.1 Settings order, places with colour names, adding, first free colour and 8 limit" | Pass |
| AC-009.2 Rename a place | `src/shared/places.test.ts`; `tests/server/place-routes.test.ts` (spaces, taken in another case, Anywhere); `tests/browser/places-settings.spec.ts` "AC-009.2 and AC-009.12 rename by button and Enter…" | Pass |
| AC-009.3 Recolour a place | `tests/server/place-routes.test.ts` (swap in one statement); `tests/server/database-rules.test.ts`; `tests/browser/places-settings.spec.ts` "AC-009.3 recolour to a free colour, swap…" | Pass |
| AC-009.4 Reorder places | `src/web/data/drag-order.test.ts`; `tests/server/place-routes.test.ts` (move, clamp, renumber); `tests/browser/places-settings.spec.ts` "Move up and Move down keep focus…", "drag reorder by mouse and touch…", "a slow move keeps focus…", "a drag lands where it's dropped while another place is open…" | Pass |
| AC-009.5 Delete a place | `tests/server/place-routes.test.ts` (every state moves, count, repeat is 404, delete while sorting); `tests/browser/places-settings.spec.ts` "AC-009.5 and AC-009.6 delete asks with counts…" | Pass |
| AC-009.6 Anywhere stays | `tests/server/database-rules.test.ts` (rename, delete and a second Anywhere refused by the database); `tests/server/place-routes.test.ts`; same browser test as AC-009.5 | Pass |
| AC-009.7 Eight long names fit | `tests/browser/places-long-names.spec.ts` on all four set-ups, with the 44-pixel and sideways-scroll checks in `expectAccessible()` | Pass |
| AC-009.8 Another device changed them | `tests/browser/places-two-devices.spec.ts` (three tests: within 60 seconds; sort card and task page; name taken, place gone, Ready's first place) | Pass |
| AC-009.9 Change the time zone | `src/web/data/time-zones.test.ts`; `tests/server/settings-routes.test.ts` (unknown and offset refused, today moves, a brought-back task stays); `tests/browser/time-zone-settings.spec.ts` (two tests, including an older name for the device's zone) | Pass |
| AC-009.10 Change reset day | `src/shared/reset-weeks.test.ts` (every weekday to every other on every weekday, Tuesday 15 December 2026, replace, cancel, year end, fast-check property); `tests/server/settings-routes.test.ts`; `tests/browser/reset-day-settings.spec.ts` | Pass |
| AC-009.11 Weeks after a change | `src/shared/reset-weeks.test.ts`; `tests/server/reset-routes.test.ts` and `tests/server/resets.test.ts` (stretched week counts once, dismissed line, "Resets finished" across short and long weeks, past weeks keep their dates); `tests/browser/reset-day-settings.spec.ts` "AC-009.11 Ready reminder line and finish screen…" | Pass |
| AC-009.12 Saves that fail | `src/web/data/places.test.ts` (a retry keeps its ID); failed-save steps in the rename, time zone and reset day browser tests; `tests/browser/places-settings.spec.ts` "a place that failed to save is forgotten on sign-out…" | Pass |
| AC-009.13 Only my own | `tests/server/every-route.test.ts` (all nine new routes from a second account); `tests/server/account-separation.test.ts`; `tests/server/logs.test.ts` (no place names or zones in logs, including a 500) | Pass |
| Everything together | `tests/browser/whole-journey.spec.ts` "AC-009.1 to AC-009.11 change places, time zone and reset day, then sort and finish a reset with 2,000 tasks and 8 places" | Pass |

Output of `bash scripts/check.sh`:

```
spec-gate: ok (009-places-and-settings is Implementing)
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

The check took five runs to come out clean, and each failure was looked at:

1. Two 009 tests failed under load. That was the focus bug below, now fixed.
2. Only the new red test for the review's drag finding failed, as intended.
3. Once, the 001 shortcut test (G then P within 1.5 seconds) failed under load. It passed 20 of 20 on its own (risk 19).
4. Once, a 009 reset day test reloaded the page before its save had finished, and Safari reported the cut-off requests as errors. The test now waits and uses the app's links (`ca7ac6a`).
5. Clean, above.

## Device checks

Two ways. First, the browser tests above, on all four set-ups: iPhone 15 (WebKit, touch), Pixel 7 (Chromium, touch), desktop Chrome and desktop Firefox (keyboard and mouse). Second, a walk through the preview link `https://prateek-ubuntu.tailbfa444.ts.net:10443`, serving this branch, with fresh pretend accounts: desktop Chrome at `1280 × 860` with keyboard and mouse, iPhone 15 on WebKit with touch, upright and sideways (`852 × 393`), and Pixel 7 on Chromium with real touch input. T3's own browser couldn't open on this computer (it needs a one-time `sudo` setup), so the walk used Playwright directly.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-009.1 | Phone, touch | Settings on the iPhone after adding Gym on the desktop | `p1-settings.png`, `p2-editing.png` | Pass. Same places in the same order, each colour named; no control under 44 pixels; no sideways scroll upright or sideways |
| AC-009.1 | Desktop, keyboard and mouse | Sign up, Settings, "Add a place", type Gym, Enter | `d1-settings.png`, `d6-settings-after.png` | Pass. Sections in order Places, Weekly reset, Time zone, Account, Keyboard shortcuts, Sign out; Pink offered as the first free colour; Gym added at the end |
| AC-009.2 | Phone, touch | Tests on iPhone 15 and Pixel 7 | Browser tests | Pass |
| AC-009.2 | Desktop, keyboard and mouse | Add " computer " | `d2-duplicate.png` | Pass. "You already have a place called Computer." beside the box, which keeps what was typed |
| AC-009.3 | Phone, touch | Open Gym | `p2-editing.png` | Pass. Each colour button names its colour and the place that has it |
| AC-009.3 | Desktop, keyboard and mouse | Gym chooses Blue, Computer's colour | Walk output | Pass. "Computer is now pink." |
| AC-009.4 | Phone, touch | Pixel 7, real touch: drag Errands to the top; swipe on a place's name | `p4-dragging.png` | Pass. Errands lands first and the page doesn't move while dragging; a swipe on the name scrolls the page by 252 pixels and moves nothing |
| AC-009.4 | Desktop, keyboard and mouse | Move up by keyboard; real mouse drag of Anywhere to the top; Escape mid-drag | `d3-editing.png`, `d4-dragging.png` | Pass. Focus stays on "Move up"; Anywhere lands first with "Anywhere moved to position 1 of 5."; Escape leaves the order |
| AC-009.5 | Phone, touch | Tests on iPhone 15 and Pixel 7 | Browser tests | Pass |
| AC-009.5 | Desktop, keyboard and mouse | Delete Errands, Escape, then Delete and confirm | `d5-delete-ask.png` | Pass. "Delete Errands? It has no tasks." with "Keep it" first; Escape returns focus to "Delete"; "Errands deleted." The count with tasks in Done, Later and Trash is in the browser test and the 2,000-task journey (250 tasks) |
| AC-009.6 | Phone, touch | Tests on iPhone 15 and Pixel 7 | Browser tests | Pass |
| AC-009.6 | Desktop, keyboard and mouse | Open Anywhere | Walk output | Pass. "Anywhere can't be renamed or deleted." with no rename box or Delete |
| AC-009.7 | Phone, touch | Tests on iPhone 15 and Pixel 7 | `places-long-names.spec.ts` | Pass |
| AC-009.7 | Desktop, keyboard and mouse | Tests on desktop Chrome and Firefox | `places-long-names.spec.ts` | Pass |
| AC-009.8 | Phone, touch | Desktop changes seen on the iPhone; tests | `p1-settings.png` | Pass. Errands deleted on the desktop is gone on the phone |
| AC-009.8 | Desktop, keyboard and mouse | Tests with two browsers | `places-two-devices.spec.ts` | Pass |
| AC-009.9 | Phone, touch | iPhone with an account made in Chrome (Asia/Calcutta) | `p2-editing.png` | Found a bug: the iPhone offered "Use this device's zone (Asia/Kolkata)" for the same zone. Fixed in `21a02cc`; now passes |
| AC-009.9 | Desktop, keyboard and mouse | Settings | `d6-settings-after.png` | Pass. "Today is Tuesday 15 December."; no device-zone button when they match |
| AC-009.10 | Phone, touch | Tests on iPhone 15 and Pixel 7 | `reset-day-settings.spec.ts` | Pass |
| AC-009.10 | Desktop, keyboard and mouse | Choose Monday on Tuesday 15 December | `d6-settings-after.png` | Pass. "This week runs until Sunday 20 December. Weeks start on Mondays from 21 December." |
| AC-009.11 | Phone, touch | Tests on iPhone 15 and Pixel 7 | `reset-day-settings.spec.ts` | Pass |
| AC-009.11 | Desktop, keyboard and mouse | Tests on desktop Chrome and Firefox, and the whole journey | `reset-day-settings.spec.ts`, `whole-journey.spec.ts` | Pass |
| AC-009.12 | Phone, touch | Tests on iPhone 15 and Pixel 7 | Failed-save steps | Pass |
| AC-009.12 | Desktop, keyboard and mouse | Tests on desktop Chrome and Firefox | Failed-save steps | Pass |

## Still works

- The full check runs every rule, server and browser test of 001 to 008 on all four set-ups; all pass. Every 006 reset and week test passed unchanged after the reset day moved into a schedule.
- `whole-journey.spec.ts` sorts 2,000 tasks into 8 places and finishes a full reset after changing places, zone and reset day.
- By hand on the preview: sign up, Ready, Settings, sign in on a second device, and Ready following the new place order.

## Independent review

GLM 5.3 Flash (the backup reviewer, because Gemini built this feature), read-only, on `05751e4`. No blocking findings. It traced the reset week rules through every call site and found them correct.

| Finding | Severity | What was done |
|---|---|---|
| Grabbing a handle while another place is open measures rows before that place closes, so the drop lands a slot away | Should fix | Confirmed by a new test that failed on all four set-ups. Fixed in `78f184a` by closing the row before measuring |
| A second finger starts a second drag | Minor | Confirmed by the same test. Fixed in `78f184a`: one drag at a time, primary pointer only |
| `pointercancel` untested | Minor | The same test now cancels a touch mid-drag and checks nothing moves |
| Place changes not forgotten on sign-out | Minor | Not reachable from the screens, because every new add starts a fresh ID; a test proves it. Fixed anyway in `3a0ae29` to match every other change |
| After `id_taken`, the button says "Save" rather than "Try again" | Minor | Left. Only an ID collision with another account causes it, and the next Save makes a new ID |

Found during validation, not by the review:

- **Focus lost after Move up or Move down when saving is slow** (the first full check failed twice under load). The buttons were disabled while every list reloaded, and focus then went to whichever row was open by then. Fixed in `cf82151`, with a test that holds the save and fails without the fix.
- **One zone, two names** (AC-009.9 above). Fixed in `21a02cc`.
- The builder reported the full check green, but the first run here failed 2 of 1,140 browser tests because of the focus bug.
- A reset day test reloaded the page before its save finished. Fixed in the test, not the app.

## For the owner to try

Preview: https://prateek-ubuntu.tailbfa444.ts.net:10443 (pretend data)

1. **Phone:** More, Settings. Drag a place by its ⠿ handle to the top, then open Ready and see the new order.
2. **Phone:** Swipe up and down over the places list. The page should scroll, and nothing should move.
3. **Desktop:** Edit a place, give it a colour another place has, and read the swap line.
4. **Desktop:** Delete a place that has tasks. It says how many move to Anywhere first.
5. **Either:** Set Reset day to Monday and read when this week ends. Set it back to Sunday to cancel.

## Not verified

- Dragging on a real iPhone. WebKit's touch was simulated with pointer events; real touch was only on emulated Android Chrome.
- T3's own browser and real devices: the walk used Playwright, because T3's browser needs a one-time `sudo` setup on this computer.
- The live copy. 009 adds a database change; `livectl update` takes and checks a copy first (D-094), but that update hasn't been run.
- Reset day replaced on or after the seventh day of a stretched week starts a new week that day (risk 17). Designed, not a bug, but untested by hand.
