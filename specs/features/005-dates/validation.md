# 005 Dates: validation

Status: Validated
Validated on: 2026-12-14
Commit: f10bdaa

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-005.1 Due in Ready | `src/shared/dates.test.ts` (`dueWords`, `dueMark`, `compareReady`), `src/shared/ready.test.ts`, `tests/server/dates.test.ts` "dates in Ready and Coming back", `tests/browser/ready-dates.spec.ts`, `tests/browser/whole-journey.spec.ts` "2,000 dated Ready tasks" | Pass |
| AC-005.2 Dates while sorting | `src/web/data/date-draft.test.ts`, `src/web/data/sort-session.test.ts` "AC-005.2 dates on the card", `tests/server/dates.test.ts` "dates while sorting", `tests/browser/sorting-dates.spec.ts` eight tests, `tests/browser/whole-journey.spec.ts` "a whole journey with dates" | Pass |
| AC-005.3 Bring back on, for a Ready task | `tests/server/dates.test.ts` "a task waiting for a day is out of Ready and its counts, and comes back on the day", `tests/browser/ready-dates.spec.ts` "a task waiting for a day appears in Ready on that day" | Pass |
| AC-005.4 Bring back on, for a Later task | `src/shared/dates.test.ts` `returnedNote`, `tests/server/dates.test.ts` "a Later task comes back when its day starts" (once under five requests at the same moment, days off, note line, old position, Later project waits, second account untouched, older Undo refused, Cairo midnight, clock changes), `tests/browser/whole-journey.spec.ts` | Pass |
| AC-005.5 Coming back | `tests/server/dates.test.ts` "Coming back is soonest first… counts use the same rows", `tests/browser/coming-back.spec.ts` four tests, `tests/browser/project-dates.spec.ts` | Pass |
| AC-005.6 Set, change and remove dates | `tests/server/dates.test.ts` "changing dates on a task" (each state, two devices, a due date moved earlier, `came_back`), `tests/browser/task-dates.spec.ts` | Pass |
| AC-005.7 Dates that clash | `src/shared/dates.test.ts` `checkDates`, `src/web/data/date-draft.test.ts`, `tests/server/dates.test.ts` "each refusal", `tests/browser/task-dates.spec.ts` (refusal, focus, half-typed, due moved earlier) and `tests/browser/sorting-dates.spec.ts` | Pass |
| AC-005.8 Moving a dated task | `tests/server/dates.test.ts` "what a change of state does to the dates" (every row of the design's table, the Ready-then-Later case, tick and Undo, restore ahead and passed), `tests/browser/task-dates.spec.ts` (each message), `tests/browser/coming-back.spec.ts` restore messages | Pass |
| AC-005.9 Dates and projects | `tests/server/dates.test.ts` "projects and their dates" (counts, not stuck, groups and order, finishing counts waiting tasks), `src/shared/projects.test.ts` `projectLine`, `orderProjects`, `tests/browser/project-dates.spec.ts` | Pass |
| AC-005.10 A project in Later | `tests/server/dates.test.ts` "making a Later project active returns its waiting Later tasks", "restoring an active project…", `tests/browser/project-dates.spec.ts` (stays in Later, Make active) | Pass |
| AC-005.11 Midnight, clock changes and travel | `src/shared/day.test.ts`, `src/web/data/today.test.ts`, `tests/server/dates.test.ts` (Cairo, London clock changes, the answer header), `tests/browser/midnight-travel.spec.ts` on all four set-ups | Pass |
| AC-005.12 Two devices, trouble and privacy | `tests/server/dates.test.ts` (two devices, `came_back`, retry after a returned restore), `tests/server/database-rules.test.ts` (each date constraint), `tests/server/account-separation.test.ts` (another account's dates), `tests/browser/task-dates.spec.ts` (failed save, came back while open) | Pass |
| Logs hold no dates | `tests/server/logs.test.ts`, including a 500 whose detail names two dates | Pass |
| Ready with 2,000 dated tasks, beside 2,000 without | `tests/browser/whole-journey.spec.ts` "with 2,000 dated Ready tasks" and the existing "with 2,000 Ready tasks" | Pass. Both show all 2,000. See Not verified for the numbers |
| Accessibility checks | `expectAccessible()` in `ready-dates`, `task-dates`, `coming-back`, `sorting-dates` and `project-dates` tests, on all four set-ups | Pass |

Output of `bash scripts/check.sh`:

```
spec-gate: ok (005-dates is Approved)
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

511 rule and server tests, and 828 browser tests on phone, phone-android, desktop and desktop-firefox. Run on a clean tree at `fb7a9ee`.

## Device checks

Driven with Playwright's Chromium against the live preview on this branch: 393 × 852 with touch only for the phone, 1280 × 720 with the keyboard and mouse for the desktop, and one pass at 844 × 390 sideways. A first-time account each time, with no instructions. Screenshots are in `/tmp/opencode/005`.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-005.1 Due in Ready | Phone, touch | Sort five thoughts with overdue, today, tomorrow and no date; open Ready | `phone-ready-dates.png` | Pass. Computer is open with "due tomorrow"; the closed Calls band says "1 overdue" beside its count, and Home shows 1 |
| AC-005.1 Due in Ready | Desktop, keyboard and mouse | Four dated tasks at one place; open Ready | `desktop-ready-dates.png` | Pass. Overdue (bold red, "overdue since 10 Dec"), due today, due tomorrow, "due 4 Jan 2027", then none. The column width is the existing design |
| AC-005.2 Dates while sorting | Phone, touch | Add a date, set due and bring back, choose Errands | `phone-sort-dates.png` | Pass. The fields are folded away behind "Add a date" and open in place; File it stays at the bottom of the screen |
| AC-005.2 Dates while sorting | Desktop, keyboard and mouse | Same | `desktop-sort-dates.png` | Pass. Dates under the project, actions and File it at the right |
| AC-005.3 Bring back on, for a Ready task | Phone, touch | File "Renew the passport" with a day ahead; open Ready and Coming back | `phone-ready-dates.png`, `phone-coming-back.png` | Pass. It is absent from Ready and waits in Coming back, saying "in Ready" |
| AC-005.3 Bring back on, for a Ready task | Desktop, keyboard and mouse | A project step filed with a day ahead; project page | `desktop-project-groups.png` | Pass. It is under Coming back, not Ready |
| AC-005.4 Bring back on, for a Later task | Both, automatic | A day passes (test-only route in the browser tests) | Covered by `whole-journey.spec.ts` on both set-ups | Pass by test. Not watched by hand: see Not verified |
| AC-005.5 Coming back | Phone, touch | More, Coming back; open a task and close it | `phone-more-count.png`, `phone-coming-back.png`, `phone-task-dates.png` | Pass. Count 2 on More, soonest first, "back Wednesday · to sort again" and "back 21 Dec · in Ready · due 13 Jan 2027" |
| AC-005.5 Coming back | Desktop, keyboard and mouse | Coming back, then a project's page | `desktop-later-project-hidden.png`, `desktop-project-groups.png` | Pass. The Waiting task says "back 21 Dec, in Ready" and "due 13 Jan 2027"; the Later task is not in the list while its project waits |
| AC-005.6 Set, change and remove dates | Phone, touch | Set both dates, save, remove one with its button, save | `phone-task-dates.png`, `phone-date-removed.png` | Pass. Remove is a real button beside each date; the hint and saved values are right |
| AC-005.6 Set, change and remove dates | Desktop, keyboard and mouse | Open a dated task and read its fields | `desktop-task-dates.png` | Pass. Due and Bring back on, each with Remove, and the hint |
| AC-005.7 Dates that clash | Phone, touch | Set Bring back on to today and save | `phone-date-refused.png` | Pass. "Choose a day after today." in red beside the field, the field outlined and holding the typed day |
| AC-005.7 Dates that clash | Desktop, keyboard and mouse | Same | `desktop-date-refused.png` | Pass. Focus is on `task-bring-back` after the refusal (read from the page) |
| AC-005.8 Moving a dated task | Phone, touch | A Later task with a day, then Make ready | `desktop-later-task-day.png`, `desktop-ready-now-message.png` (desktop; the phone makes the same request) | Pass. "It's ready now, so it won't come back on 18 Dec." and the dates clear |
| AC-005.8 Moving a dated task | Desktop, keyboard and mouse | Same, plus a Later list row | `desktop-later-task-day.png` | Pass. The Later list row says "back tomorrow · Computer" |
| AC-005.9 Dates and projects | Phone, touch | Projects with only a waiting task | Covered by `project-dates.spec.ts` on the phone set-up | Pass by test |
| AC-005.9 Dates and projects | Desktop, keyboard and mouse | Projects, then the project page | `desktop-projects-coming-back.png`, `desktop-project-groups.png` | Pass. "1 coming back" instead of Stuck, and the Ready and Coming back groups, each task once |
| AC-005.10 A project in Later | Phone, touch | Nothing visible to do by hand today: its day must pass | Covered by `project-dates.spec.ts` on the phone set-up | Pass by test |
| AC-005.10 A project in Later | Desktop, keyboard and mouse | A Later project with a waiting task; Coming back, then Make active | `desktop-later-project-hidden.png`, `desktop-project-made-active.png` | Pass. "Clear the shelf" is absent from Coming back while the project waits, and appears after Make active; the returned count needs a day to pass, so it is test-only |
| AC-005.11 Midnight, clock changes and travel | Both, automatic | A list left open across the day, and an account in another zone | `tests/browser/midnight-travel.spec.ts` on all four set-ups | Pass by test. Not seen by hand: the preview has no test routes and changing the zone is feature 009 |
| AC-005.12 Two devices, trouble and privacy | Both, automatic | A failed save, a task that came back while open, a second account | `tests/browser/task-dates.spec.ts`, `tests/server/dates.test.ts`, `tests/server/account-separation.test.ts` | Pass by test. Nothing to drive by hand without a second account and a lost connection |

Sideways phone (844 × 390): Ready and the sort card scroll only up and down; the page never scrolls sideways (`phone-landscape-ready.png`, `phone-landscape-sort-dates.png`, measured 0 pixels of overflow). At this width the card uses the desktop split, as tested.

## Still works

- The whole check passes, which runs every browser test of 001 to 004 on all four set-ups: catching thoughts, the sort card, Ready and its ticks, With others, Later, Done, Trash, the task page, Projects, What's next, Settings, the menu and shortcuts. 828 browser tests, plus 511 rule and server tests.
- The same journey by hand on both devices: create an account, catch five thoughts, sort them with places and dates, tick one and undo. The header, menu and catch box behave as before.
- Older tests changed only for an answer gaining a field or a fake answer gaining one: `ready.test.ts`, the Ready answers in `sort-routes` and `project-routes`, the project list line, the counts in `list-routes`, and one fake restore answer in `trash.spec.ts`.

## Independent review

Model used: `opencode-go/glm-5.3-flash` (opencode, variant high), on the branch diff against `main`, the requirements, the plan and the design, with AC-005.4 as the focus. Findings and what was done about each:

| `POST /api/tasks/:id/move` ignored `openedAs`, which the design says it takes: a task page open on a task that became a loose end then acted on it silently instead of answering `came_back` | **Fixed.** `moveBody` accepts `openedAs`, `moveTask` answers 409 `came_back`, and the task page sends it and shows the same message and Unsorted link as a save. New tests: `tests/server/dates.test.ts` "a move says the task came back…" and `tests/browser/task-dates.spec.ts` the same criterion |
| `readyTaskFor` answered a spent bring back day, against the design's "null for a Ready task whose day has come" | **Fixed.** It takes today and answers null once the day has come; `undo-finish` passes it. New test in `tests/server/dates.test.ts` "an undo of a tick says nothing about a spent day" |
| The card's filing notice said "back 20 Dec" where the wording table says a weekday for 2 to 6 days | **Fixed.** It now uses `bringBackWords`, so "Filed in Computer, back Friday."; the browser tests assert the wording |
| Project-level bring-backs leave `last_change_id` null, where a task restored from Trash re-points it | Left as designed. A null ID is what makes an older Undo say "changed", which is right when the app moved the task by itself; a repeated project change answers 0 and touches nothing. I found no failing path |
| `bringBackDue` leaves out only Later projects, not Finished or Trashed ones | Left as designed: the design excludes a Later project, and no route can leave a still-Later task inside a Finished or Trashed project (finishing, deleting and restoring move or clear its tasks). I found no failing path |
| The digit-shortcut guard while typing in a date field looked untested | It is tested: `tests/browser/sorting-dates.spec.ts` "typing a day's number never chooses a place" types into Due and checks no place is chosen |
| Security, privacy, the migration, and test assertions | Checked and found sound: every query runs inside `withAccount`, the second-account tests are real, the `/test/*` routes exist only in the browser test server and a product test proves they 404, no dates reach the logs, and the migration matches the design |

## For the owner to try

The preview is running this branch: https://prateek-ubuntu.tailbfa444.ts.net:10443

1. **Phone:** Unsorted, catch a thought, Start sorting, Add a date, set a due day and a day to come back, File it. It is not in Ready; More → Coming back shows it.
2. **Phone:** Ready: an overdue task at a closed place says "1 overdue" beside the count.
3. **Desktop:** open a task, set Bring back on to today and save. It is refused beside the field and focus is there. Then remove a date with Remove.
4. **Desktop:** Projects: a project whose only task waits says "1 coming back". Open it and read the Coming back group.
5. **Either:** Later: a task says the day it comes back; Make ready says it won't come back then.

## Not verified

- **A real phone and iOS Safari.** The phone checks ran in Chromium at 393 × 852 with touch, not on the owner's handset. The date picker is the part most likely to differ, and the plan makes the owner's phone the check.
- **AC-005.4's exact moment by hand.** A Later task returning to Unsorted, with its note line, was proven with the test-only date route in `tests/server/dates.test.ts` and `whole-journey.spec.ts`, not watched on a device: the preview has no test route, and waiting for a real midnight was out of scope.
- **The `returned` messages** on Make active and on restoring a project need a day to have passed, so they are test-only too.
- **The 2,000 dated tasks timing.** Both tests show all 2,000 and pass; the dated one records its time as a Playwright annotation rather than asserting a number, because the undated test already carries the existing desktop bound.
- **A real screen reader.** Wording, labels, `role="status"` and focus are checked by the tests and the markup, not by listening to one.
- **Changing the account's time zone in the app.** Out of scope for 005 (feature 009); travel was simulated with the test-only zone route.
