# 004 Projects: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests and browser rules are in the [design](design.md). In short:

1. **A projects table, and a link on each task.** Stuck is worked out each time, never stored.
2. **Moving a project to Later changes only the project.** Lists leave its tasks out, so coming back can't lose anything.
3. **Changes take turns within an account,** so two devices can't leave an unfinished task in a finished project.
4. **The server says when a choice is needed.** "Mark them all done or keep them?" always counts what is really there.
5. **Two bugs from 002 and 003 are fixed first,** because projects use the same code.

## Alternatives rejected

- **Storing "stuck" or counts on the project.** Every task change would have to keep them right. Counting is quick at this size.
- **Moving the tasks too when a project goes to Later.** Coming back would mean remembering each one's old state.
- **Locking each project and task row.** Some changes start from a task and others from a project, so two devices could block each other.
- **A separate list request for projects in Later, Done and Trash.** Two lists that load and fail separately, and counts that could disagree.
- **A pop-up for "What's next?"** It would take focus and interrupt. R-006 only says the app asks.
- **No new packages.**

## Data and API changes

`migrations/0005_projects.sql` adds one table, two columns on `tasks`, their rules, indexes and grants. Existing tasks aren't altered. Going back: run its Undo part as the owner role and remove the `0005` migration row. That loses projects and which tasks were in them, but no task.

The routes are in the [design](design.md#requests). The existing ones only gain fields.

## Two bugs to fix first

Both made a browser test fail once on 2026-12-13, and both were then reproduced on purpose.

| Bug | Cause | Fix |
|---|---|---|
| On the sort card, a letter typed right after the box gets focus is lost ("abc" became "bc") | `sorting.tsx` selects all the words one frame after focus, even if typing has begun | In that frame, select only if the box still holds the original words |
| After closing a task, any later refresh of the list pulls the keyboard focus back to that task, so Enter opens it instead of pressing the button | The `focusTask` effects in `ready.tsx`, `list-screen.tsx` and `unsorted.tsx` run on every new list | Move focus once per visit, by `location.key`. Put it in one shared hook, `ui/use-focus-once.ts` |

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [x] 1. **The lost letter** (AC-002.1). `features/sorting/sorting.tsx`. Browser test: focus the box and change its value in one `evaluate`, wait 100 ms, type on, and nothing is lost.
- [x] 2. **The focus that jumps back** (AC-003.8). `ui/use-focus-once.ts`, `ready.tsx`, `list-screen.tsx`, `unsorted.tsx`. Browser test: close a task, focus "Make ready", add a task from elsewhere, refresh, and focus stays.
- [x] 3. **The table and columns** (AC-004.13). `migrations/0005_projects.sql` exactly as in the design, `db/tables.ts`. Tests in `account-separation.test.ts` and `database-rules.test.ts`: every constraint, another account's project, and a deleted project only clears the link.
- [x] 4. **Shared rules** (AC-004.1, AC-004.5). `src/shared/projects.ts` with rule tests: stuck for each mix of counts and states, order, the one line, limits by code point, the suggested name.
- [x] 5. **Taking turns** (AC-004.12). `db/take-turn.ts`, used in `lockTask` and the purge. Test: two changes in one account take turns, and another account doesn't wait. No older test changes.
- [x] 6. **Create, read and edit projects, on the server** (AC-004.1, AC-004.3, AC-004.13). `features/projects/`, `features/project-changes/`, `tasks/project-tasks.ts`, `http/project-routes.ts`, `http/build-server.ts`. Tests in `tests/server/project-routes.test.ts`: repeats, limits, two devices on different fields, counts, second account.
- [ ] 7. **Steps, and a task's project, on the server** (AC-004.2, AC-004.11). `tasks/add-step.ts`, `edit-task.ts`, `get-task.ts`, `list-ready.ts`. Tests: repeated step, project not active, each state allowed or refused, names in Ready.
- [ ] 8. **Later and back, on the server** (AC-004.9). `project-changes/move-project.ts`, `tasks/settle-project.ts`, `list-ready.ts`, `list-state.ts`, `move-task.ts`, `undo-finish.ts`. Tests: hidden from three lists and their counts, back with the same place, name, day and order, and a reopened task answers `hiddenIn`.
- [ ] 9. **Finish and reopen, on the server** (AC-004.8). Tests: `choose` with counts, both choices, nothing unfinished, a step added at the same moment, reopened and restored tasks leave it, and a failure part way changes nothing.
- [ ] 10. **Delete, restore and purge, on the server** (AC-004.10). `restore-project.ts`, `restore-task.ts`, `purge-trash.ts`, `list-state.ts`. Tests: both choices, only the right tasks return, one restored alone first, tasks trashed earlier, 30 days, no other task purged, second account.
- [ ] 11. **A card's project, on the server** (AC-004.4). `sort-task.ts`, `move-task.ts`, `undo-card.ts`. Tests: existing, new, a retry with another name or none, not active, the three quick buttons, undo removes it, undo keeps it if changed or shared.
- [ ] 12. **Logs** (non-functional). `tests/server/logs.test.ts`: no project name or "Done when" on any new route, including a 500.
- [ ] 13. **The browser's data layer.** `data/refresh.ts`, `projects.ts`, `project-changes.ts`, `use-projects.ts`, `use-project.ts`, `step-drafts.ts`, `request.ts`, and the wider shapes in `tasks.ts`. Sign-out also forgets `task`, `projects` and `project`. Tests with fake requests.
- [ ] 14. **The menu, and Settings in More** (Screens). `app-layout.tsx`, `more.tsx`. Add `openSettings(page)` to `tests/browser/setup.ts` and use it in older tests that pressed "Settings" in the menu. Don't link Projects yet.
- [ ] 15. **The Projects list, adding and editing** (AC-004.1, AC-004.5). `features/projects/`, `app.tsx`, the menu link, G then P in `shared/shortcuts.ts` and `app/shortcuts.ts`. Browser tests: limits, two with one name, stuck first, empty, failed load, failed save, the shortcut.
- [ ] 16. **The shared tick row, with no change anyone sees.** `ui/tick-row.tsx`, `ready.tsx`. Older tests keep passing unchanged.
- [ ] 17. **The project page: tasks and steps** (AC-004.2, AC-004.3). `ui/step-form.tsx`, `features/projects/`, `task-page.tsx` for the way back. Browser tests: missing fields, several steps in a row, tick and undo, Done closed at first, focus after closing a task.
- [ ] 18. **Finish, Later and delete on the page** (AC-004.8 to AC-004.10, AC-004.12). `ui/choice-dialog.tsx`. Browser tests: each choice, Cancel, nothing to ask, changed elsewhere, failed and tried again.
- [ ] 19. **Projects in Later, Done and Trash** (AC-004.8 to AC-004.10). `features/lists/`. Browser tests: marked "Project", Make active, Reopen, Delete, Restore, "Deleted with (project)", the three messages, counts on More.
- [ ] 20. **The Project field on a task, and names in Ready** (AC-004.2, AC-004.11). `task-page.tsx`, `ready.tsx`. Browser tests: change, None, a project in Later still listed, refused, two devices.
- [ ] 21. **The card's Project field** (AC-004.4). `sort-session.ts`, `sorting.ts`, `sorting.tsx`. Session tests and browser tests: none, existing, new, changed name, missing name, not active, double press, undo both ways, back to None, "File it" still in reach on a phone.
- [ ] 22. **What's next?** (AC-004.6). `tick-list.ts`, `whats-next.ts`, `ready.tsx`. Session tests with a fake clock for every rule in the design. Browser tests: each answer, two projects, typing in the box, leaving Ready, focus unmoved, the first 500 ms.
- [ ] 23. **Nothing is ready** (AC-004.7). `ready.tsx`. Browser tests: with loose ends, with a stuck project, with neither.
- [ ] 24. **Everything together.** Extend `whole-journey.spec.ts`: sort into a new project, tick, answer "What's next?", move to Later and back, finish, reopen, delete and restore. Time Ready with 2,000 tasks over 100 projects. Update `CHANGELOG.md` and `specs/architecture.md`.

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard and mouse. Every new screen state gets `expectAccessible()`.

| Criterion | Rule and session tests | Server tests | Browser tests, phone and desktop |
|---|---|---|---|
| AC-004.1 | Limits, order | Create, edit, repeat | Add, edit, errors, empty |
| AC-004.2 | Step drafts | Step, repeat, not active | Several steps, errors, name in Ready |
| AC-004.3 | | Tasks in order, none from Trash | Sections, tick and undo, focus back |
| AC-004.4 | Session: project choices, retry, undo | Create with the card, undo rules | All choices, errors, double press, undo |
| AC-004.5 | Every mix of counts | Counts | Words as well as colour, changes at once |
| AC-004.6 | Queue and clock | | Answers, two at once, typing, leaving, focus |
| AC-004.7 | | | Three cases |
| AC-004.8 | | Choices, races, left project | Question, reopen, message |
| AC-004.9 | | Hidden, then exactly as before | Lists, counts, back, message |
| AC-004.10 | | Choices, restore, purge | Question, Trash rows, restore, message |
| AC-004.11 | | Each state | Change, None, current one in Later |
| AC-004.12 | Retry keeps its ID | All or nothing, two devices | Failed save and load, changed elsewhere |
| AC-004.13 | | Every route, and the product role directly | Not found page |

## Risks and stop points

| Risk | What we do |
|---|---|
| A bulk change finishes or deletes the wrong tasks | One transaction, one statement per group, and tests that count every other task before and after |
| An older list forgets to hide tasks of a project in Later | One shared filter, and a test that compares lists and counts |
| "What's next?" gets in the way | Its rules are in one tested file, and the owner tries it on a real phone |
| The card gets too tall for a phone keyboard | One closed select. "File it" in reach is tested at phone size |
| The feature is the largest so far | Server first, then screens. After task 12 everything can be checked without a screen |

Stop and ask when:

- the design's SQL, grants or the account lock have to change
- a privacy test fails for a reason you can't explain
- an older test has to change for a reason other than Settings moving to More, or an answer gaining fields
- any request would delete a task, other than the 30-day purge
- you want a new package
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
