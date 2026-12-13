# 003 Other lists: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests and browser rules are in the [design](design.md). In short:

1. **One move request** changes a task's state, whether it comes from a card or a list. The database keeps each state's required fields honest.
2. **The card's four actions share one undo.** The original words and note are copied before a card action, as in 002.
3. **Task details send only changed fields.** Two devices changing different fields both keep their work; the last save wins for one field.
4. **The server works out lists and counts together,** using the account's time zone for Done and exact moments for Trash.
5. **Trash deletes its own 30-day-old rows** per account, at start and daily, so no data leaks between accounts.

## Alternatives rejected

- **A separate route for each list action.** More routes and more chance for rules to drift. One move request with a target state is smaller.
- **Saving the whole task from the details screen.** A whole-row save would lose another device's field. Only the changed fields are sent.
- **Keeping a full copy of the task for undo.** The 002 copy of words and note is enough, because every card action starts from a loose end.
- **Purging with the owner connection.** It would give product code a way around the account rules. The purge uses the accounts list and one filtered delete per account.
- **A virtual list for the new lists.** Not needed; the same `content-visibility` treatment as Ready is enough.
- **No new packages.**

## Data and API changes

`migrations/0004_other_lists.sql`, four new columns and their rules, plus indexes, a delete grant for product rows and the "Undo" part, all in the [design](design.md#database). Existing tasks are not altered. Going back leaves every task in place; older code simply doesn't show the new lists. Run the Undo as the owner role and remove the `0004` migration row.

The five list and details screens use the requests in the [design](design.md#requests). `undo-sort` becomes `undo-card` and the 002 screen moves to it.

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [x] 1. **The new columns** (AC-003.1 to AC-003.8). `migrations/0004_other_lists.sql` exactly as in the design, `src/server/db/tables.ts`. Tests in `tests/server/account-separation.test.ts` and `tests/server/database-rules.test.ts`: With others needs a name and day, Later can't keep a name, Trash needs both trash fields, another account's place fails, and the product role can delete only its own tasks.
- [x] 2. **Shared days and note links** (AC-003.6, AC-003.7, AC-003.8). `src/shared/day.ts` (`localDay`, `addDays`, `compareDays`), `src/shared/note-links.ts` (plain runs and http/https links only), with fast-check tests for day boundaries and link parsing.
- [x] 3. **Card moves and one undo, on the server** (AC-003.1 to AC-003.3). `features/tasks/move-task.ts`, extend `sort-task.ts` with `withWhom`, `undo-card.ts`, `features/accounts/index.ts` (time zone lookup), `http/task-routes.ts`. Tests in `tests/server/other-list-routes.test.ts`: someone else, Later, Done, Trash, original words, repeated moves, one undo for all four, another account, logs hold no names.
- [x] 4. **Lists and counts, on the server** (AC-003.4 to AC-003.7, AC-003.9). `features/tasks/list-state.ts`, `counts.ts`, `get-task.ts` extended, `http/task-routes.ts`. Tests: order, Done's 90 local days, Trash's 30 days and days left, counts equal lists, empty and second account.
- [x] 5. **Between lists, restore and purge** (AC-003.4 to AC-003.7). `features/tasks/restore-task.ts`, `purge-trash.ts`, transitions in `move-task.ts`, `main.ts`. Tests: every state to every allowed state, wrong state, place gone to Anywhere, restore after 30 days not found, purge across two accounts and batches.
- [x] 6. **Details and edits, on the server** (AC-003.8). `features/tasks/edit-task.ts`, extend `get-task.ts`, `http/task-routes.ts`. Tests: each field alone, two devices on different fields, same field last wins, limits, place rules, another account, log privacy.
- [ ] 7. **The browser's data layer** (all ACs). `data/tasks.ts`, `data/use-task-list.ts`, `data/use-counts.ts`, `data/use-task.ts`, `data/changes.ts`. Tests with a fake clock and fake requests: one save at a time, retry keeps the change ID, a stale list can't undo a move, lists and counts refresh after a change.
- [ ] 8. **Place buttons and the place question, with no change anyone sees** (AC-003.4 to AC-003.8). `ui/place-buttons.tsx`, `ui/place-picker.tsx`, refactor `features/sorting/sorting.tsx` to use them. Browser tests keep passing, including 44-pixel targets.
- [ ] 9. **More and the menu** (AC-003.9). `features/more/`, `app/app.tsx`, `app-layout.tsx`. More lists the four counts; menu order Ready, Unsorted, More, Settings. Browser tests: counts, current link, empty state, phone and desktop.
- [ ] 10. **With others** (AC-003.4). `features/lists/with-others.tsx`, row actions, `data/changes.ts` wiring. Browser tests: order, done, take back asks a place, edit, empty, failed load, failed action.
- [ ] 11. **Later and its shortcut** (AC-003.5, AC-003.9). `features/lists/later.tsx`, G then L in `shared/shortcuts.ts`, `app/shortcuts.ts`, `?` list. Browser tests: newest first, make ready with and without a place, delete, keyboard, empty and failed.
- [ ] 12. **Done** (AC-003.6). `features/lists/done.tsx`. Browser tests: 90-day boundary, newest first, reopen with and without a place, dropping a name, cancelling, empty and failed.
- [ ] 13. **Trash** (AC-003.7). `features/lists/trash.tsx`. Browser tests: days left, restore to each state, place gone says Anywhere, changed elsewhere says so, empty and failed.
- [ ] 14. **The task, as a page and a panel** (AC-003.8). `features/task/`, `data/use-task.ts`, `ui/note-text.tsx`, `app/app.tsx`. Browser tests: phone page, desktop panel beside its list, words/note/place edits, state picker, note links safe and opened, not found, failed save, focus returns.
- [ ] 15. **The card's someone else and quick actions** (AC-003.1 to AC-003.3). `features/sorting/`, `data/sort-session.ts`, `data/sorting.ts`. Browser tests: switching sides keeps both, name validation, one "More actions" control, three actions, one undo for all four, phone and desktop.
- [ ] 16. **Everything together** (all ACs). Extend `tests/browser/whole-journey.spec.ts`: hand over, keep, finish, delete, restore and reopen, by touch and keyboard. Update `CHANGELOG.md`, `specs/roadmap.md` status only after validation.

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard. Every new screen state gets `expectAccessible()`.

| Criterion | Rule tests | Server tests | Browser tests, phone and desktop |
|---|---|---|---|
| AC-003.1 | Name limits | With others saved, repeated, original note | Switch sides, name errors, failed save, one task |
| AC-003.2 | Before copy | Later/Done/Trash keep or drop the right fields | Each action, untouched card, double press, failure |
| AC-003.3 | | Undo each of the four, changed since | Undo on card and ending, changed card |
| AC-003.4 | | Order, take back, done, counts | Order, actions, place question, empty, failed |
| AC-003.5 | | Order, make ready, delete | Newest first, place question, empty, failed |
| AC-003.6 | Local day 89/90/91 | Cut-off, reopen, drop name | Boundary, reopen, cancel, empty, failed |
| AC-003.7 | Day maths | Restore, Anywhere, changed since, purge | Days left, restore, place gone, expired, empty |
| AC-003.8 | Note links | Each field, two fields, same field, limits | Page/panel, edits, state change, links, 404, failure |
| AC-003.9 | | Counts equal lists | Counts, current link, G then L, empty |
| Logs | | Words, note, name, place not logged | |
| Accessibility | | | Every state, 44 pixels, keyboard order |

## Risks and stop points

| Risk | What we do |
|---|---|
| A state change forgets to clear a field it can't have | The database rules refuse it, and every transition is tested |
| Two devices overwrite different fields | Details send only changed fields, with a two-device test |
| Trash purge deletes the wrong account's task | It lists accounts and uses `withAccount`; a cross-account test |
| The desktop panel loses the list or focus | The panel uses the task's current list; focus returns to its row |
| A 90-day or 30-day edge differs by a time zone | Shared day tests use far-off zones and midnight |

Stop and ask when:

- the design's SQL, delete grant or database permissions have to change
- a privacy test fails for a reason you can't explain
- an older test has to change for a reason other than the `undo-card` rename or the new More menu
- you want a new package
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
