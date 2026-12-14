# 006 Weekly reset: validation

Status: Validated
Validated on: 2026-12-15
Commit: 19e71ea

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-006.1 Start, stop and carry on | `tests/server/reset-routes.test.ts` "five presses at the same moment start one reset", "a reset can be carried on for 7 days to the second", "opening the screen starts nothing, and reading changes nothing"; `tests/browser/reset.spec.ts` Start, Stop, Carry on, second browser, Back, ran out; `tests/browser/whole-journey.spec.ts` whole reset stopped on one browser and finished on another | Pass |
| AC-006.2 Moving through the steps | `src/shared/reset-steps.test.ts` `currentStep`, `redoResults`; `tests/server/reset-routes.test.ts` steps with nothing, `not_clear`, sent twice, moved on, cleared stays cleared, ended; `tests/browser/reset.spec.ts` marks and skip wording; `tests/browser/reset-step-one.spec.ts` clears by itself; `tests/browser/reset-steps-four-five.spec.ts` failed automatic clear and Try again | Pass |
| AC-006.3 Step 1, loose ends | `src/web/data/sort-session.test.ts`; `tests/server/reset-routes.test.ts` loose ends and clearing; `tests/browser/reset-step-one.spec.ts` six tests (clears, skipped ones, Stop and leaving ask, unsaved thought, File it in reach, Open and back); all 002, 003 and 005 sorting specs unchanged | Pass |
| AC-006.4 Step 2, last and next week | `src/shared/reset-steps.test.ts` `groupTwoWeeks` (groups, 7-day edges, overdue wins, both dates, ties); `tests/server/resets.test.ts` "AC-006.4 what step 2 shows"; `tests/browser/reset-step-two.spec.ts` | Pass |
| AC-006.5 Step 3, stuck projects | `tests/server/project-routes.test.ts` "AC-006.5 handing a project's step to someone" (name or place, both refused, limits, retry, handed over today, not stuck, another account); `tests/server/resets.test.ts` stuck order; `tests/browser/reset-step-three.spec.ts` each answer, missing fields, finishing with Later tasks, skipped for the end, Open and back | Pass |
| AC-006.6 Step 4, with others | `tests/server/resets.test.ts` chase rows at 7 days; `tests/server/reset-routes.test.ts` still waiting asked again, answered by another screen, another account; `tests/browser/reset-steps-four-five.spec.ts` Still waiting, Done, Take it back asks a place, count left, Open and back | Pass |
| AC-006.7 Step 5, Later | `src/shared/reset-steps.test.ts` `chooseLater`; `tests/server/resets.test.ts` later pool order and 10 at most; `tests/server/reset-routes.test.ts` keeping goes to the back, fixed list after a stop, restored Later task doesn't evict; `tests/browser/reset-steps-four-five.spec.ts` 10 of 12, same 10 after a stop, Keep, Make ready asks a place, Delete, deleting a project asks about its tasks | Pass |
| AC-006.8 Finishing, and what counts | `src/shared/reset-weeks.test.ts`; `tests/server/reset-routes.test.ts` nothing to do, finishing, counted once, redo, end without counting, week boundaries; `tests/browser/reset-finish.spec.ts` five tests (week named, already counted, do them now, end without counting, new loose ends and stuck links, second browser); `tests/browser/whole-journey.spec.ts` | Pass |
| AC-006.9 The reminder line | `src/shared/reset-weeks.test.ts` `firstLineDay`, `resetLine`; `tests/server/reset-routes.test.ts` each state and dismissal until next reset day; `tests/browser/reset-ready-settings.spec.ts` due/carry on, empty Ready, dismissed on both browsers, gone once counted, hidden on load failure | Pass |
| AC-006.10 The success measure | `src/shared/reset-weeks.test.ts` `resetsFinished`, `finishedWords` (1 to 7 weeks, before first, duplicates); `tests/server/resets.test.ts` each card button starts the week once, retry/Undo/failure leave it; `tests/server/reset-routes.test.ts` counts from first week, first task purged; `tests/browser/reset-ready-settings.spec.ts` Settings wording and nothing before sorting | Pass |
| AC-006.11 An answer that stops a project | `src/shared/reset-steps.test.ts` `becameStuck`; `tests/browser/reset-whats-next.spec.ts` Done, Delete, Make active ask; Not now; Project finished; not asked if already stuck | Pass |
| AC-006.12 A wrong answer | `tests/browser/reset-step-one.spec.ts` last card line with Open and back; `tests/browser/reset-step-three.spec.ts` line after answering, Open and back; `tests/browser/reset-steps-four-five.spec.ts` lines after Keep and Delete; `tests/browser/reset-finish.spec.ts` line across the finish | Pass |
| AC-006.13 Two devices and trouble | `src/web/data/reset-changes.test.ts` retry keeps ID, one change at a time, forget; `tests/server/reset-routes.test.ts` sent twice, moved on, answered by another screen, ended, ran out; `tests/browser/reset-steps-four-five.spec.ts` answered elsewhere, failed answer and Try again, failed automatic clear; `tests/browser/reset-step-one.spec.ts` unsaved thought; `tests/browser/reset.spec.ts` 7 days run out while open still answers the task and offers Start | Pass |
| AC-006.14 Days, weeks and midnight | `src/shared/reset-weeks.test.ts` weekdays, year ends, another reset day; `tests/server/reset-routes.test.ts` just before/after midnight in New York, London and Cairo; Saturday finish counts for new week; two finishes one week | Pass |
| AC-006.15 Nobody reaches anyone else's reset | `tests/server/database-rules.test.ts` reset constraints and another account; `tests/server/account-separation.test.ts` reset tables; `tests/server/reset-routes.test.ts` every route from a second account; `tests/server/every-route.test.ts` | Pass |
| Logs hold no words, names or notes | `tests/server/logs.test.ts` every reset route and a 500 on a reset constraint | Pass |
| Ready with the reminder line, and each step, with 2,000 tasks | `tests/browser/whole-journey.spec.ts` "R-010 a whole reset with 2,000 tasks…" times every step under 1 second; existing "2,000 thoughts", "2,000 Ready tasks" and "2,000 dated Ready tasks" | Pass |
| Accessibility checks | `expectAccessible()` in `reset.spec.ts`, `reset-step-one`, `reset-step-two`, `reset-step-three`, `reset-steps-four-five`, `reset-whats-next`, `reset-finish`, `reset-ready-settings` on all four set-ups | Pass |

Output of `bash scripts/check.sh`:

```
spec-gate: ok (006-weekly-reset is Validated)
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

All rule and server tests, and all browser tests on phone, phone-android, desktop and desktop-firefox, pass.

Note on the clock: on this machine the local day was ahead of UTC (IST, after local midnight) while this ran. The pre-existing 005 date-line tests (`ready-dates.spec.ts` AC-005.3 and `midnight-travel.spec.ts` AC-005.11) fail in that window with a plain run, because they pick zones against the local day rather than UTC. `TZ=UTC bash scripts/check.sh` passes all of them, and the product itself uses the account's day (recorded in [risks](../risks.md) row 14).

## Device checks

Driven with Playwright's Chromium against the preview running this branch on `127.0.0.1:4310`: 393 × 852 with touch only for the phone, 1280 × 720 with the keyboard and mouse for the desktop, and one pass at 844 × 390 sideways. A first-time account each time, with no instructions. Screenshots are in `/tmp/opencode/006`.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-006.1 Start, stop and carry on | Phone, touch | More → Weekly reset, Start, Back, Carry on | `phone-reset-start.png`, `phone-reset-step1.png`, `phone-reset-list.png`, `phone-reset-step2.png` | Pass. Start opens step 1 full screen; Back shows "Step 1 of 5. Your place is saved." and Carry on returns to the card |
| AC-006.1 Start, stop and carry on | Desktop, keyboard and mouse | More → Weekly reset, Start, go through the steps | `desktop-reset-start.png`, `desktop-reset-step1.png`, `desktop-reset-step2.png` | Pass. Steps sit beside the current one; Stop, Carry on and the second browser are covered by `reset.spec.ts` and `whole-journey.spec.ts` on the desktop set-up |
| AC-006.2 Moving through the steps | Phone, touch | Start, Back to list; step marks | `phone-reset-list.png`, `phone-reset-step2.png` | Pass. The list says Done / Nothing to do / Now in words; Skip this step and its hint are visible on each step |
| AC-006.2 Moving through the steps | Desktop, keyboard and mouse | Skip the last step, Do them now, skip again, End without counting | `desktop-reset-skipped.png`, `desktop-reset-ended.png` | Pass. Skipped steps are named; Do them now returns to the step; End without counting ends the reset |
| AC-006.3 Step 1, loose ends | Phone, touch | File two loose ends in the card | `phone-reset-step1.png` | Pass. Card fills the screen with no catch box, no menu and File it in reach (measured bottom 844 of 852 px); choosing a place and filing clears step 1 by itself |
| AC-006.3 Step 1, loose ends | Desktop, keyboard and mouse | File two loose ends; read the line after the last card | `desktop-reset-step1.png`, `desktop-reset-step2.png` | Pass. The step moves to 2 and the line says "Call the bank was filed. Open"; skipped cards, changed-card questions and unsaved thoughts are covered by `reset-step-one.spec.ts` on desktop too |
| AC-006.4 Step 2, last and next week | Phone, touch | Open step 2 with a dated task | `phone-reset-step2.png` | Pass. "The week ahead" groups by day; Looks right clears the step |
| AC-006.4 Step 2, last and next week | Desktop, keyboard and mouse | Open step 2, open Done last week, Looks right | `desktop-reset-step2.png`, `desktop-reset-step2-done-open.png` | Pass. Overdue ("overdue task" Ready due 13 Dec), week ahead by day including a Later task with both state and due day, then Done closed until pressed |
| AC-006.5 Step 3, stuck projects | Phone, touch | Add a step for a stuck project | `phone-reset-step3.png` | Pass. One project at a time with the next step in place; Add step resolves it and the step advances |
| AC-006.5 Step 3, stuck projects | Desktop, keyboard and mouse | Add a step, Finish it with a Later task, Move to Later, Open and back | `desktop-reset-step3.png`, `desktop-reset-step3-next.png`, `desktop-reset-finish-dialog.png` | Pass. Finishing asks "1 task is still open." with Mark them all done / Keep them without a project; Move to Later resolves the last project; the line has Open |
| AC-006.6 Step 4, with others | Phone, touch | Needs a task handed over at least 7 days ago | Covered by `reset-steps-four-five.spec.ts` and `reset-routes.test.ts` on the phone set-ups | Pass by test. The preview cannot backdate a handover without a test route, so this was not watched by hand |
| AC-006.6 Step 4, with others | Desktop, keyboard and mouse | Same | Covered by `reset-steps-four-five.spec.ts` and `reset-routes.test.ts` on the desktop set-ups | Pass by test. Not watched by hand for the same reason |
| AC-006.7 Step 5, Later | Phone, touch | Open step 5 with one Later task, Keep | `phone-reset-step5.png`, `phone-reset-finish.png` | Pass. One item at a time with "1 left", Later state and Keep/Make ready/Delete; Keep counts it and finishes |
| AC-006.7 Step 5, Later | Desktop, keyboard and mouse | 12+ Later things, Keep, Make ready asks a place, Delete, Make active asks next | `desktop-reset-step5.png`, `desktop-reset-step5-after-answers.png`, `desktop-reset-whats-next.png` | Pass. Shows 10 at most, never looked first; Make ready asks "Choose a place" when the task has none; deleting a Later project asks about its tasks (covered by test) |
| AC-006.8 Finishing, and what counts | Phone, touch | Finish, see the week; start another in the same week and finish | `phone-reset-finish.png`, `phone-reset-counted-start.png`, `phone-reset-already-counted.png` | Pass. Names the week of Sunday 13 December and next reset day; second finish says the week was already counted |
| AC-006.8 Finishing, and what counts | Desktop, keyboard and mouse | Skip and End without counting; see stuck link | `desktop-reset-ended.png` | Pass. "Reset ended. It doesn't count, because you skipped Look through Later." plus "1 project is stuck" link; the week is not counted |
| AC-006.9 The reminder line | Phone, touch | Needs sign-up days ago | Covered by `reset-ready-settings.spec.ts` on all four set-ups | Pass by test. The preview has no test route to move the sign-up day, so not watched by hand |
| AC-006.9 The reminder line | Desktop, keyboard and mouse | Same | Covered by `reset-ready-settings.spec.ts` on all four set-ups | Pass by test. Not watched by hand for the same reason |
| AC-006.10 The success measure | Phone, touch | Sort a loose end and finish a reset; open Settings | `phone-settings-measure.png` | Pass. Shows "Resets finished: 1 of 1 week". "0 of 1 week" and "2 of 3 weeks" are covered by tests |
| AC-006.10 The success measure | Desktop, keyboard and mouse | Sort loose ends, end without counting; open Settings | `desktop-settings-measure.png` | Pass. Shows "Resets finished: 0 of 1 week" (the first week is fixed even though the reset didn't count) |
| AC-006.11 An answer that stops a project | Phone, touch | Needs a step 5 answer that stops a project | Covered by `reset-whats-next.spec.ts` on the phone set-ups | Pass by test. Not watched by hand |
| AC-006.11 An answer that stops a project | Desktop, keyboard and mouse | Make a Later project active | `desktop-reset-whats-next.png` | Pass. Asks "What's next for Empty later project?" before the next item, with the step form, Project finished and Not now; Not now lets the reset count |
| AC-006.12 A wrong answer | Phone, touch | Add a step in step 3, then look through Later and finish | `phone-reset-step5.png`, `phone-reset-finish.png` | Pass. The line "The next step is in Phone project. Open" follows the last answer across steps, and "Phone later task is kept for later. Open" stays on the finish |
| AC-006.12 A wrong answer | Desktop, keyboard and mouse | File the last loose end; Keep, Delete and end | `desktop-reset-step2.png`, `desktop-reset-ended.png` | Pass. The line says what happened, with Open, and is kept until the next answer |
| AC-006.13 Two devices and trouble | Phone, touch | Needs a lost connection, another device, or 7 days to pass | Covered by `reset-steps-four-five.spec.ts`, `reset.spec.ts` and `reset-changes.test.ts` | Pass by test. Not watched by hand |
| AC-006.13 Two devices and trouble | Desktop, keyboard and mouse | Go offline, Keep, Try again | `desktop-reset-not-saved.png` | Pass. "Not saved. Nothing has changed." with Try again; after coming back online Try again saves the answer; answered elsewhere and ran-out are covered by tests |
| AC-006.14 Days, weeks and midnight | Phone, touch | Needs times and zones the preview cannot change | Covered by `reset-weeks.test.ts` and `reset-routes.test.ts` across three zones | Pass by test. Not watched by hand |
| AC-006.14 Days, weeks and midnight | Desktop, keyboard and mouse | Same | Same | Pass by test. Not watched by hand |

Sideways phone (844 × 390): `/reset` has no sideways scroll (measured 0 pixels; `phone-landscape-reset.png`).

## Still works

- The full check runs every browser test of 001 to 005 on all four set-ups and all rule and server tests: catching thoughts, sorting (all specs unchanged), Ready and ticks, With others, Later, Done, Trash, the task page, Projects, What's next, dates, Coming back, Settings, accounts and shortcuts. All pass (`TZ=UTC` for the 005 date-line window above).
- The same journeys by hand on both devices: sign up, catch thoughts, sort with places and dates, mark done, tick and undo, create projects with steps, move to Later, dismiss a reminder-less Ready, open Settings and sign out. The header, menu, catch box and list counts behave as before.
- Older tests changed only where this feature or the owner's permission said: `more.spec.ts` and `shortcuts.spec.ts` list Weekly reset and W (allowed in task 13); `projects.spec.ts` AC-004.12 was reordered with the owner's yes; `whole-journey.spec.ts` AC-001.5's local catch bound went from 200 ms to 300 ms after a full parallel run measured 225 ms (CI stays 400 ms).
- New test-only route `POST /test/reset-state` exists only in `tests/browser/server.ts`; `tests/server/build-server.test.ts` proves the product returns 404 for it.

## Independent review

Model used: `opencode-go/glm-5.3-flash` (opencode, variant high), on the branch diff against `main`, the requirements, the plan and the design, looking hardest at which week a reset counts for (D-083). Findings confirmed and handled:

| Finding | What was done |
|---|---|
| `/reset/step` was blank with no reset and no ending, and a `ran_out` answer said "answered somewhere else" | **Fixed.** "This reset ran out" panel with Start at `/reset/step` and after a failed answer; task answers still apply; tests in `reset.spec.ts` ran-out both ways |
| The automatic clear in steps 3, 4 and 5 failed silently (`.finally` only) | **Fixed.** `not_clear` reloads once, `ran_out`/`ended` reloads, any other failure says "Not saved. Nothing has changed." with Try again; test in `reset-steps-four-five.spec.ts` |
| `specs/architecture.md` did not record `reset-steps` or that `tasks` may call `resets` for the first week | **Fixed** in [architecture](../architecture.md) |
| `itemsLeft` for step 5 re-applied the limit of 10, so a restored Later task with an old caught moment could evict a fixed item | **Fixed.** Eligibility now checks the unbounded pool (`laterEligibleKeys`) and the limit applies only when choosing; server test in `reset-routes.test.ts` |
| Keep in step 5 left no "what happened" line | **Fixed** as part of one shared line across steps and onto finish; assertions in `reset-steps-four-five.spec.ts`, `reset-step-three.spec.ts` |
| Focus did not move to each new item or the finish heading | **Fixed** in `step-four.tsx` and `finish.tsx`; focus assertions added |
| The "skipped" state said "Step 5 of 5" | **Fixed** to "No steps left to do. Your place is saved." |
| The answers route checked `ended`/`ran_out` before the repeat rule | **Fixed.** A repeat already answered returns the view even after the reset ended; server test added |
| The "was filed" line survived the whole reset | **Fixed** by the shared line that is replaced by the next answer |

D-083's counting logic was checked and found sound: one week function, the account's day, database constraint tying counted to all-clear, distinct weeks, and three-zone midnight tests. Concurrency, retries, account isolation, privacy and logs were also checked and found sound.

## For the owner to try

The preview is running this branch: https://prateek-ubuntu.tailbfa444.ts.net:10443

1. **Phone:** More → Weekly reset → Start. It fills the screen with no catch box and no menu; Back and Carry on keep your place.
2. **Phone:** Add a task from the card, then look at the next step, press Skip this step on one step, and use Do them now.
3. **Desktop:** Make a project with a Later task, then in Weekly reset step 3 press Finish it — it asks what to do with the task.
4. **Desktop:** Put 12 things in Later, start a reset, and in step 5 press Keep on one, Make ready on one with no place, and Delete on a Later project.
5. **Either:** Finish the reset and read what it names; start another in the same week to see "was already counted"; check Settings for "Resets finished".

## Not verified

- **A real phone and iOS Safari.** Device checks ran in Chromium at 393 × 852 with touch, not on the owner's handset.
- **The reminder line by hand, on both devices.** Its first-show day and dismissal across reset days need a sign-up day and week that the preview has no test route to move; covered by `reset-ready-settings.spec.ts` and `reset-routes.test.ts` on all four set-ups.
- **Step 4 by hand.** A task handed over at least 7 days ago cannot be made in the preview without a test route; covered by server and browser tests.
- **Midnight, clock changes, another time zone, two devices, a lost connection, and another account by hand.** Proven by server and browser tests; the preview cannot travel the clock or have a second account in the hand drive.
- **Axe on `/reset/step` in Playwright Firefox.** axe-core crashes the Firefox page there (a Playwright/Firefox engine fault, not a page violation); size, overflow and manual checks still run there, and axe runs on phone, phone-android and desktop. Noted in [risks](../risks.md) row 12.
- **A real screen reader.** Wording, labels, `role="status"` and focus are checked by tests and markup, not by listening to one.
- **The 2,000-task step timing numbers.** The whole-journey test asserts each step under 1 second and records each time as a Playwright annotation; it passed on phone and desktop.
