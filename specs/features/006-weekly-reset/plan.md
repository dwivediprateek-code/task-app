# 006 Weekly reset: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests, wording and browser rules are in the [design](design.md). In short:

1. **The answer is the change itself.** "Done" in a reset is the same request as "Done" in With others. The reset only looks at what is left, so two devices can't disagree.
2. **The server decides when a step is clear,** and which week a reset counts for, in the account's time zone.
3. **Progress is five saved results,** one for each step. The current step is the first one still to do.
4. **Looking changes nothing.** Opening the screen or Ready never starts, moves or finishes a reset.
5. **The same parts as elsewhere:** the sort card, the place picker, the questions about a project's tasks, and their messages.

## Alternatives rejected

- **The reset keeps its own copy of every answer.** Two records of one fact, which disagree when a task is changed on another screen.
- **Moving on as soon as a list is loaded.** Ready refreshes every minute, so a reset could finish by itself.
- **Progress kept in the browser.** It couldn't carry on from another device.
- **Working out the weeks from tasks.** Trash empties after 30 days, so the first week would move.
- **Reusing Ready's "What's next?" panel.** It's built to wait and stay out of the way. Here it is the next thing to answer.
- **No new packages.**

## Data and API changes

`migrations/0007_weekly_reset.sql` adds three tables and one empty column each on tasks and projects. Existing rows aren't altered. Going back: run its Undo part as the owner role and remove the `0007` migration row. That loses resets and last looks, but no task or project.

The eight new routes are in the [design](design.md#requests). One existing route, adding a step, also takes a name instead of a place.

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [x] 1. **The tables** (AC-006.15). `migrations/0007_weekly_reset.sql` exactly as in the design, `db/tables.ts`. Tests in `database-rules.test.ts` and `account-separation.test.ts`: each constraint, another account's resets, items and settings, and a purged task taking its item with it.
- [x] 2. **Weeks** (AC-006.8, AC-006.9, AC-006.10, AC-006.14). `src/shared/reset-weeks.ts`. Rule tests: every weekday, year ends, the line in each state, sign-up on a Sunday, one to seven weeks of use, a week before the first one, two resets in one week, another reset day.
- [x] 3. **Steps** (AC-006.2, AC-006.4, AC-006.11). `src/shared/reset-steps.ts`. Rule tests: each mix of results, redo, every group and its edges at 7 days, a task both overdue and coming back, `becameStuck`.
- [x] 4. **Last looks and the first week** (AC-006.7, AC-006.10). The `resets` area, `sort-task.ts`, `move-task.ts`, `move-project.ts`. Tests in a new `tests/server/resets.test.ts`: each card button sets the week once, a retry and an Undo leave it, moving to Later sets a look, restoring doesn't, neither touches the change ID.
- [x] 5. **Hand over a step** (AC-006.5). `tasks/add-step.ts`, `project-routes.ts`. Tests: a name or a place but never both, limits, a retry, handed over today, the project stops being stuck, another account.
- [x] 6. **What each step shows** (AC-006.3 to AC-006.7). `tasks/reset-lists.ts`, `projects/look-at.ts`, `projectSummaries`. Tests: 7 days exactly, a Later project left out everywhere, order, 10 at most, put in Later during the reset.
- [x] 7. **Start, view and clear** (AC-006.1, AC-006.2, AC-006.8, AC-006.13, AC-006.14). `reset-steps/`, `http/reset-routes.ts`, `every-route.test.ts`. Tests: five starts at once, 7 days to the second, steps with nothing, `not_clear`, sent twice, two devices, a cleared step with something new, finishing at midnight in three zones, nothing at all to do, reading changes nothing.
- [x] 8. **Answers, redo and end** (AC-006.6, AC-006.7, AC-006.8, AC-006.13). Tests: still waiting asked again next time, keep goes to the back, answered by a change on another screen, items fixed after a stop, redo keeps answers and counts, end doesn't count, the week counted once, another account on every route.
- [x] 9. **The reminder and the measure** (AC-006.9, AC-006.10). The summary and dismiss routes, `signedUpAt`. Tests: each state, dismissed until the next reset day, 2 of 3 weeks, the first task purged.
- [x] 10. **Logs** (non-functional). `logs.test.ts`: no words, names or notes on any reset route, including a 500.
- [x] 11. **The browser's data layer** (AC-006.13). `resets.ts`, `use-reset.ts`, `reset-changes.ts`, `step-drafts.ts`, `refresh.ts`, `query-client.ts`, and forgetting on sign-out. Tests: a retry keeps its ID, one change at a time, another account.
- [ ] 12. **Browser test helpers.** The test-only routes in `tests/browser/server.ts`, and helpers in `setup.ts` for a reset at any step. The server test that the product has no `/test` route covers the new one.
- [ ] 13. **The screen, Start and the list of steps** (AC-006.1, AC-006.2). `features/reset/`, `more.tsx`, `app.tsx`, `app-layout.tsx`, `shortcuts.ts` in `app` and `shared`. Browser tests: start, stop, carry on from a second browser, Back on a phone, W, no catch box on a phone, skip says what it means, ran out. `more.spec.ts` and `shortcuts.spec.ts` change because they list what exists.
- [ ] 14. **Step 1** (AC-006.3, AC-006.12). `sorting.tsx` and its prop, `sort-session.ts`, `app.tsx`. Browser tests: clears by itself, skipped ones, changed card asks on each way out, unsaved thought, the last card's line, "File it" in reach on a phone. All of 002, 003 and 005's sorting tests pass unchanged.
- [ ] 15. **Step 2** (AC-006.4). Browser tests: each group, Done closed, a task opened and changed, nothing to show.
- [ ] 16. **Step 3** (AC-006.5, AC-006.12). `ui/step-form.tsx`, `project-page.tsx` for `from`. Browser tests: each answer, missing fields, finishing with Later tasks, left for the end, Open and back.
- [ ] 17. **Steps 4 and 5** (AC-006.6, AC-006.7, AC-006.12). Browser tests: each answer, places asked, deleting a project, 10 of 12, same 10 after a stop, answered elsewhere, failed and tried again.
- [ ] 18. **A project that stops** (AC-006.11). Browser tests: done, delete and make active each ask, Not now, finished, not asked if it was stuck before.
- [ ] 19. **Finishing** (AC-006.8). Browser tests: the week named, already counted, do them now, end without counting, new loose ends and a stuck project with links, seen on a second browser.
- [ ] 20. **Ready and Settings** (AC-006.9, AC-006.10). `reset-line.tsx`, `ready.tsx`, `settings.tsx`. Browser tests: each wording, dismissed on both browsers, gone once counted, beside an empty Ready, the measure, nothing shown if it can't load.
- [ ] 21. **Everything together.** Extend `whole-journey.spec.ts` with a full reset, stopped on one browser and finished on another, and time each step with 2,000 tasks. Update `CHANGELOG.md`, `specs/architecture.md` (the two areas, and what `tasks` may call) and the [glossary](../../glossary.md) ("Last look", `last_looked_at`; "First week", `first_week_starts_on`).

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard and mouse. Every new screen state gets `expectAccessible()`.

| Criterion | Rule and session tests | Server tests | Browser tests, phone and desktop |
|---|---|---|---|
| AC-006.1 | | One start, 7 days, reading | Start, stop, second browser |
| AC-006.2 | Current step | Nothing to show, stays cleared | Moves on, focus, skip, marks |
| AC-006.3 | Last filed | Loose ends left | Card, ending, leaving, unsaved |
| AC-006.4 | Groups and edges | Rows, Later projects | Groups, open and return |
| AC-006.5 | Drafts | Hand over, stuck order | Each answer, left for the end |
| AC-006.6 | | 7 days, asked again | Each answer, place asked |
| AC-006.7 | | Order, 10, back of the queue | Each answer, same 10 |
| AC-006.8 | Results | Counts, once, redo, end | Each ending and its links |
| AC-006.9 | Each state | Summary, dismiss | Each wording, both browsers |
| AC-006.10 | 1 to 7 weeks | First week kept | Settings wording |
| AC-006.11 | `becameStuck` | | Asked, not asked, Not now |
| AC-006.12 | | | Line, Open and back |
| AC-006.13 | Retry keeps its ID | Sent twice, moved on, ran out | Failed save, answered elsewhere |
| AC-006.14 | Weeks | Midnight, clock changes, zones | Week from the account's day |
| AC-006.15 | | Every route and the database | |

## Risks and stop points

| Risk | What we do |
|---|---|
| A reset counts for the wrong week, or not at all, and spoils the success measure | One function decides the week, on the server. The database refuses a counted reset with a skipped step. Tests at midnight in three zones |
| The sort card breaks, because it now lives in two places | One optional prop. Every older sorting test must pass unchanged |
| It's the biggest feature so far, and the builder loses its way | 21 small commits, server first. After task 12 the server part is complete and tested |
| The last step clears before "What's next?" is asked | Nothing is cleared while a question is open. Task 18 tests it on the last item |
| The steps feel long | The owner tries a full reset on both devices before merging |

Stop and ask when:

- the design's SQL, grants or the account lock have to change
- an older sorting, projects or dates test has to change. Only the two named in task 13 may, and answers that gain a field
- `tasks` would need to call `resets` for anything except the first week
- a privacy test fails for a reason you can't explain
- you want a new package
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
