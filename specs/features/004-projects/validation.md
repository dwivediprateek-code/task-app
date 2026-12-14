# 004 Projects: validation

Validated on: 2026-12-14
Commit: 414c418

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-004.1 Create and edit | `tests/browser/projects.spec.ts` (empty, limits, two with one name, stuck on its own page), `tests/server/project-routes.test.ts` "AC-004.1 adding and editing a project", `src/shared/projects.test.ts` `checkProject` | Pass |
| AC-004.2 Add a step | `tests/browser/projects.spec.ts` (missing step or place, several in a row, Ready shows the project), `tests/server/project-routes.test.ts` "AC-004.2 adding a step", `tests/browser/whole-journey.spec.ts` 2,000 steps over 100 projects | Pass |
| AC-004.3 A project's own tasks | `tests/browser/projects.spec.ts` (tick and undo, Done closed with its count, focus after closing a task), `tests/server/project-routes.test.ts` "AC-004.3 a project's own page" | Pass |
| AC-004.4 Choose a project while sorting | `tests/browser/projects.spec.ts` ten tests (None, existing, new, changed name, missing name, not active, double press, undo both ways, phone reach), `src/web/data/sort-session.test.ts` "AC-004.4", `tests/server/sort-routes.test.ts` and `project-routes.test.ts` "AC-004.4 a card's project" | Pass |
| AC-004.5 Stuck | `tests/browser/projects.spec.ts` "stuck projects come first", `src/shared/projects.test.ts` `isStuck`, `projectLine`, `orderProjects`, `tests/server/project-routes.test.ts` "AC-004.1 and AC-004.5 the Projects list" | Pass |
| AC-004.6 What's next? | `tests/browser/whats-next.spec.ts` ten tests, `src/web/data/whats-next.test.ts` nine, `src/web/data/tick-list.test.ts` "AC-004.6 a tick settling", `tests/browser/whole-journey.spec.ts` the whole life | Pass |
| AC-004.7 Nothing is ready | `tests/browser/ready-empty.spec.ts` three tests, `src/shared/projects.test.ts` `orderProjects` | Pass |
| AC-004.8 Finish and reopen | `tests/browser/projects.spec.ts` six tests, `tests/server/project-routes.test.ts` "AC-004.8 finishing and reopening a project" (counts, keep, nothing unfinished, a step added between question and answer, reopening an unfinished task) | Pass |
| AC-004.9 Move to Later and back | `tests/browser/projects.spec.ts` four tests (including Undo after another device moved it), `src/web/data/tick-list.test.ts` "AC-004.9 what an undo says", `tests/server/project-routes.test.ts` "AC-004.9 moving a project to Later and back" (same place, name, day and order) | Pass |
| AC-004.10 Delete and restore | `tests/browser/projects.spec.ts` five tests, `tests/server/project-routes.test.ts` "AC-004.10 deleting and restoring a project" (order in Trash, restore, restored alone, kept tasks, the 30-day purge takes no other task) | Pass |
| AC-004.11 A task's project | `tests/browser/projects.spec.ts` four tests, `tests/server/project-routes.test.ts` "AC-004.11 a task's project" | Pass |
| AC-004.12 Two devices and trouble | `tests/browser/projects.spec.ts` five tests (failed load, failed save, changed elsewhere, failed finish, project not active), `tests/server/take-turn.test.ts`, `tests/server/project-routes.test.ts` "two devices editing different fields" | Pass |
| AC-004.13 Nobody reaches anyone else's projects | `tests/server/project-routes.test.ts` "AC-004.13 another account's project", `tests/server/account-separation.test.ts` "the database keeps projects and their tasks apart too", `tests/server/database-rules.test.ts` | Pass |
| Logs hold nothing private | `tests/server/logs.test.ts` | Pass |
| Ready within 1 second, 2,000 tasks over 100 projects | `tests/browser/whole-journey.spec.ts` "2,000 Ready steps over 100 projects" | Phone 497 ms; desktop 1,093 ms alone, up to 2,121 ms with the whole check running. The test fails above 5,000 ms as a gross guard. See Not verified |
| Accessibility checks | `expectAccessible()` on every new screen state, in every browser test above | Pass |

Output of `bash scripts/check.sh`:

```
spec-gate: ok (004-projects is Implementing)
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

687 browser tests on phone, phone-android, desktop and desktop-firefox, plus the rule and server tests. Run on a clean tree at `414c418`.

## Device checks

Driven with Playwright's Chromium against the preview: 390 × 844 with touch only for the phone, 1280 × 800 with the mouse and keyboard for the desktop, plus one pass at 844 × 390 sideways. First-time account each time, no instructions. Screenshots are in `/tmp/opencode/shots` on this computer.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-004.1 Create and edit | Phone, touch | Projects with none, Add a project, Name and Done when, Add project | `phone-03-projects-empty.png`, `phone-04-project-stuck.png` | Pass. "No active projects yet." and one clear button. The new project says "Stuck: no next step" in red on its own page |
| AC-004.1 Create and edit | Desktop, keyboard and mouse | Same, then Edit | `desktop-03-projects-empty.png`, `desktop-04-project-stuck.png` | Pass. The list sits on the left and the project on the right, both saying stuck |
| AC-004.2 Add a step | Phone, touch | Add a step, step and Computer, Add step | `phone-05-project-with-step.png` | Pass. The step appears at once and the box is ready for another |
| AC-004.2 Add a step | Desktop, keyboard and mouse | Same | `desktop-05-project-with-step.png` | Pass |
| AC-004.3 A project's own tasks | Phone, touch | Tick a Ready step in the project, Undo; Done stays closed | Covered by the browser tests; `phone-05-project-with-step.png` | Pass |
| AC-004.3 A project's own tasks | Desktop, keyboard and mouse | Open a task from the project and Close it | `desktop-22-task-project-field.png` (opened from Done) | Pass |
| AC-004.4 Choose a project while sorting | Phone, touch | New project… in the card's Project field, a name, a place, File it | `phone-07-sort-card-project.png`, `phone-08-sort-done.png` | Pass. The Project field sits under the places and File it stays in reach |
| AC-004.4 Choose a project while sorting | Desktop, keyboard and mouse | Same | `desktop-07-sort-card-project.png` | Pass |
| AC-004.5 Stuck | Phone, touch | Projects before and after a step | `phone-04-project-stuck.png`, `desktop-04-project-stuck.png` | Pass. Words as well as colour, and gone as soon as a step exists |
| AC-004.5 Stuck | Desktop, keyboard and mouse | Same | `desktop-04-project-stuck.png` | Pass |
| AC-004.6 What's next? | Phone, touch | Tick the last step, wait for Undo to go, read the question, add a step | `phone-09-whats-next.png`, `phone-10-whats-next-answered.png` | Pass. It takes the bottom of the screen, asks once, and leaves on an answer |
| AC-004.6 What's next? | Desktop, keyboard and mouse | Same | `desktop-09-whats-next.png` | Pass |
| AC-004.7 Nothing is ready | Phone, touch | Ready with no tasks and two stuck projects | `phone-18-ready-nothing-with-projects.png` | Pass. "Nothing is ready", then Projects, stuck first |
| AC-004.7 Nothing is ready | Desktop, keyboard and mouse | Same | `desktop-18-ready-nothing-with-projects.png` | Pass |
| AC-004.8 Finish and reopen | Phone, touch | Finish, read the count, Mark them all done; Done, Reopen | `phone-14-finish-dialog.png`, `phone-16-done-list-project.png`, `phone-17-done-reopened.png` | Pass. The project is marked "Project" in Done |
| AC-004.8 Finish and reopen | Desktop, keyboard and mouse | Same | `desktop-14-finish-dialog.png`, `desktop-16-done-list-project.png` | Pass |
| AC-004.9 Move to Later and back | Phone, touch | Move to Later, Later list, Make active, Ready | `phone-11-project-in-later.png`, `phone-12-later-list-project.png`, `phone-13-later-made-active.png` | Pass. Its work disappears from Ready and comes back |
| AC-004.9 Move to Later and back | Desktop, keyboard and mouse | Same | `desktop-12-later-list-project.png` | Pass |
| AC-004.10 Delete and restore | Phone, touch | Delete, read the counts, Delete them too, Trash, Restore | `phone-19-delete-dialog.png`, `phone-20-trash-project.png`, `phone-21-trash-restored.png` | Pass. Each task says "Deleted with Garden fence" |
| AC-004.10 Delete and restore | Desktop, keyboard and mouse | Same | `desktop-19-delete-dialog.png`, `desktop-20-trash-project.png` | Pass |
| AC-004.11 A task's project | Phone, touch | Open a Done task with a project, read the Project field | `phone-22-task-project-field.png` | Pass. It shows the project's name |
| AC-004.11 A task's project | Desktop, keyboard and mouse | Same | `desktop-22-task-project-field.png` | Pass |
| AC-004.12 Two devices and trouble | Phone, touch | Nothing visible to try: the failed load, failed save and changed-elsewhere states are driven by the browser tests | — | Covered by tests |
| AC-004.12 Two devices and trouble | Desktop, keyboard and mouse | Same | — | Covered by tests |
| AC-004.13 Nobody reaches anyone else's projects | Phone, touch | Nothing visible to try: proven against the server and the database rules | — | Covered by tests |
| AC-004.13 Nobody reaches anyone else's projects | Desktop, keyboard and mouse | Same | — | Covered by tests |

Sideways phone (844 × 390): the project page, its step form and the sort card scroll only up and down; the page never scrolls sideways. Screenshots `phone-landscape-*.png`. At this width the desktop split comes in, with the list beside the page.

## Still works

- The 003 whole-journey test ("hand over, keep, finish, edit, reopen and restore") failed twice during this validation, on the desktop set-up, at the step where it closes a task's panel and then acts on the row. The cause is in that test, not the app: after Close it waits for a heading "Later", which the task page's own split already shows, so it can click the row before the panel has gone and the task's words then appear twice. It passed alone 3 times out of 3 and in other full runs. The one-line fix is to wait for the panel to go before acting on the row; that is an older test, so it needs the owner's yes before I change it.

- The whole check passes, which runs every browser test of features 001 to 003 on all four set-ups: catching thoughts, the sort card, Ready and its ticks, With others, Later, Done, Trash, the task page, Settings, the menu and shortcuts. 687 browser tests, plus the rule and server tests.
- The two older whole-journey tests (the 001 journey on each device, and the 003 hand-over, finish, reopen and restore journey) still pass unchanged.
- With projects, the 2,000 Ready test shows 1,093 ms against 1,091 ms without them at the same size: projects add nothing measurable to Ready.

## Independent review

`glm-5.3-flash` (opencode, variant high), on the branch diff against `main`, the requirements and the plan. It confirmed the server layer, the account lock, the all-or-nothing changes and the three levels of account separation, and found:

| Finding | What I did |
|---|---|
| Undo after another device moved the project to Later, or finished it, dropped the message and flashed the task back into Ready | Fixed. The tick list now carries `hiddenIn` and `leftProject` from the answer, Ready announces the project's name and state, and the task is no longer put back in the cached list. New tests: three in `src/web/data/tick-list.test.ts` and one browser test in `tests/browser/projects.spec.ts` |
| A retried card quick action answered `projectName: null` | Fixed in `move-task.ts`, with the repeat asserted in the server test "the quick buttons keep the project" |
| The 1-second target was measured but not asserted | The test now fails above 5,000 ms as a gross regression guard. A tighter bound was flaky under parallel load (2,121 ms on a busy desktop), so the 1-second target is still reported as not met rather than asserted |
| `purgeProjects` deleted from `projects` while living in the tasks area | Moved to `src/server/features/projects/purge-projects.ts`, called through its `index.ts`, as the architecture says |
| A tick whose save worked but whose answer was lost never asked "What's next?" | Fixed: `dropGone` now settles a dropped failed finish. New test "a tick that saved after all settles when a fresh list drops it" |
| AC-004.4's "for Me or Someone else" only tested for Me | Added a server test: a card for someone else joins a project |
| Undo repeats lose `projectKept`, and counts refetch more than they need | Left as they are, and recorded: the first is display only (nothing is created twice), the second is fine at this size |
| Spec-silent: no Restore or Reopen on a project's own page; ticking is offered on a Later project's page | Left alone, because the spec doesn't decide either. Asked the owner in the handover |

## For the owner to try

The preview is running this branch: https://prateek-ubuntu.tailbfa444.ts.net:10443

1. **Phone:** Projects, Add a project with a name and a Done when. It opens saying "Stuck: no next step". Add a step.
2. **Phone:** Unsorted, catch a thought, Start sorting, choose "New project…" in the Project field and file it.
3. **Phone:** Ready, tick the last step of a project. After the 5 seconds, answer "What's next?".
4. **Desktop:** G then P, then Finish a project with an open step and read the question. Reopen it from Done.
5. **Either:** Delete the project with its tasks, then Restore it from Trash.

## Not verified

- **The 1-second target on a desktop.** 2,000 tasks over 100 projects show in 497 ms on the phone and 1,093 ms on the desktop when it has the machine to itself; 2,121 ms while the whole check runs in parallel. The same 2,000 tasks with no projects take 1,091 ms, so this is the existing cost of drawing 2,000 rows on this machine, not something 004 added. It needs a decision of its own.
- **A real phone.** The phone checks ran in Chromium at 390 × 844 with touch only, not on the owner's handset or in iOS Safari.
- **A real screen reader.** The announcement of "What's next for (project)?" and the rest is checked by the tests and the markup, not by listening to a screen reader.
- **An intermittent failure in an older test.** See "Still works": the 003 whole-journey test needs one extra wait, with the owner's yes.
- **Two points the spec doesn't decide**, so I didn't: whether a project's own page should offer Restore or Reopen when it is in Trash or finished (today those live only in the lists), and whether a Later project's tasks should still be tickable on its own page. Both are asked in the handover.
- **Firefox's screen-reader path.** Firefox's content process crashes inside the accessibility checker when a section is named by `aria-labelledby` pointing at its heading, so the two new sections use `aria-label` instead. The behaviour is the same for a person; the reason is recorded in the code.
