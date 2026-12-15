# 009 Places and settings: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests, rules, screens and wording are in the [design](design.md). In short:

1. **The database keeps places valid.** Unique names and colours, eight known colours, one Anywhere that can't be renamed or deleted. The server checks first for clear messages, and the database catches two devices at once.
2. **Every place change takes the account's turn,** the lock tasks and projects already use. Deleting a place, moving its tasks to Anywhere and renumbering happen in one transaction.
3. **Reset day is a short history.** Each change is a row, and one pure function says which reset week a day is in. The six places that used the fixed Sunday call it instead.
4. **Time zone changes one column.** The server already works out today from it on every request.
5. **Dragging is our own small piece of code** on Pointer Events, beside "Move up" and "Move down", with the same request behind both.

## Alternatives rejected

- **A drag package.** Checked on npm on 2026-12-15: `@dnd-kit/core` 6.3.1 (MIT) hasn't had a release since December 2024. Its successor `@dnd-kit/react` is 0.5.4, before 1.0, and was released three days ago, inside our two-week rule. `sortablejs` 1.15.7 (MIT) isn't made for React and changes the page behind React's back. `@atlaskit/pragmatic-drag-and-drop` 4.0.1 (Apache 2.0) is built on the browser's own drag, which is weak on phones. Reordering up to 8 rows in one list is about 150 lines of our own code.
- **Storing the reset day on the account.** Past weeks would lose their dates after a change, and "Resets finished" would count the wrong weeks.
- **Working out reset weeks by subtracting 7 days.** Wrong as soon as one week is stretched or shortened.
- **A database trigger for Anywhere.** A check and two restrictive rules do it, and still let removing an account remove its Anywhere.
- **Moving dates when the zone changes.** Dates are days the person chose (R-009).
- **Undo for deleting a place.** It would need to remember which tasks moved. It asks first instead (D-097).

## Data and API changes

`migrations/0009_places_and_settings.sql`, exactly as in the [design](design.md#database). It adds rules to `places`, three rights for the product role and one for the accounts role, and the `reset_day_changes` table. No row is changed. Going back: run its Undo part as the owner role and remove the `0009` migration row. That loses reset day changes, so weeks fall back to Sundays, but no place, task or reset.

The live copy takes a copy of its database before the update, as every update does (D-094). Its places are the five defaults, which meet every new rule.

New requests: add, rename, recolour, move, count and delete a place, and read and change settings. All are in the [design](design.md#requests). `GET /api/places` gains `isAnywhere`.

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [x] 1. **The database** (AC-009.1 to AC-009.6, AC-009.13). The migration, `db/tables.ts` (`ResetDayChangeRow`, in `ProductTables`). Tests in `database-rules.test.ts`: each rule refuses what it should, swapping colours and renumbering in one statement, Anywhere can't be deleted or added, removing an account still removes everything, the accounts role can change `time_zone` and nothing new besides. `account-separation.test.ts`: another account's places and reset day changes.
- [x] 2. **Reset weeks with changes** (AC-009.10, AC-009.11). `src/shared/reset-weeks.ts` as in the design. Rule tests: every weekday changed to every other on every weekday, Tuesday 15 December 2026 to Monday gives the week 13 to 20 December, choosing today's weekday, replace and cancel, a year end, `earlierWeeks` across a stretched week, `firstLineDay` after a change, the fast-check property. Every 006 rule test passes unchanged.
- [x] 3. **Reset weeks on the server** (AC-009.11). `resets/schedule.ts`, then `view.ts`, `settle.ts`, `summary.ts`, `first-week.ts` and `countedWeeksBetween` use the schedule. Tests in `resets.test.ts` and `reset-routes.test.ts`: a reset in the stretched week counts for its first day, twice counts once, a dismissed line stays dismissed until the new day, "Resets finished" over a short and a long week, a past reset keeps its week. Every 006 server test passes unchanged.
- [x] 4. **Settings requests** (AC-009.9, AC-009.10, AC-009.12). `http/settings-routes.ts`, `accounts/time-zone.ts`, `resets/schedule.ts`. Tests: unknown, offset and empty zones refused, an old name accepted, today moves with the zone, a Later task brought back stays, reset day change, replace, cancel, a repeat changes nothing more, another account.
- [x] 5. **Add, rename, recolour, move** (AC-009.1 to AC-009.4, AC-009.6, AC-009.12, AC-009.13). `places/`, `http/place-routes.ts`, `src/shared/places.ts`. Tests: limits and spaces, names taken in another case, Anywhere, nine places refused, a repeat with the same ID, an ID from another account, swap, move to each end and past it, two devices adding the same name at once.
- [x] 6. **Delete a place** (AC-009.5, AC-009.8, AC-009.13). `place-changes/`, `tasks/move-to-place.ts`. Tests: tasks in every state move and keep everything else, the count, Anywhere refused, a repeat is 404, a sort to the place at the same moment ends in Anywhere or "not found", never an error, positions renumbered.
- [x] 7. **Every route and the logs.** `every-route.test.ts` lists the new routes and tries each from a second account. `logs.test.ts`: no place names or zones in any log line, including a 500.
- [x] 8. **The browser's data layer** (AC-009.8, AC-009.12). `web/data/places.ts`, `web/data/settings.ts`, `web/data/drag-order.ts`, and what each change refreshes. Tests: a retry keeps its ID, the landing index for every pointer height, what refreshes after each change.
- [x] 9. **Settings layout, the list and adding** (AC-009.1, AC-009.2). `features/settings/`. Browser tests: the order of sections, each place with its colour in words, add, the first free colour, 8 is the most, rename by button and by Enter, Escape and Cancel, each error beside the box with the text kept. `settings.spec.ts` may change, because it lists what is on the screen.
- [x] 10. **Recolour** (AC-009.3). Browser tests: a free colour, a swap and its words, each colour button named with the place that has it.
- [x] 11. **Move up and Move down** (AC-009.4). Browser tests: each end, focus stays on the button, Ready and the sort card follow, number keys when sorting.
- [x] 12. **Dragging** (AC-009.4). `use-drag-order.ts`. Browser tests: mouse on desktop, touch Pointer Events on the phone set-ups, Escape, letting go outside, scrolling the page by a row doesn't start a drag, the screen-reader message, eight rows fit on the iPhone 15 set-up.
- [x] 13. **Delete and Anywhere** (AC-009.5, AC-009.6). Browser tests: the count with tasks in Done, Later and Trash, none, "Keep it" and Escape return focus, the result words, Anywhere has no rename or delete and says why, but can move and recolour.
- [x] 14. **Eight long names** (AC-009.7). Browser tests on every set-up: Ready, sort card, task page, add a step, "What's next?", each with 8 places of 20 characters. CSS fixes only where needed.
- [x] 15. **Another device** (AC-009.8). Browser tests with two browsers: a change seen within 60 seconds, a sort card and a task page with the deleted place, a rename to a name just taken, a change to a place just deleted, Ready opens its first place.
- [x] 16. **Time zone** (AC-009.9, AC-009.12). Browser tests: choose a zone, today's words change, a due date stays, the device's zone offered only when it differs, a failed save.
- [x] 17. **Reset day** (AC-009.10, AC-009.11, AC-009.12). Browser tests: the waiting words, replace, cancel, the line on Ready after a change, the finish screen names the stretched week, a failed save.
- [x] 18. **Everything together.** Extend `whole-journey.spec.ts`: change places, zone and reset day, then sort and finish a reset, with 2,000 tasks and 8 places. Update `CHANGELOG.md`, `specs/architecture.md` (the `place-changes` area, what it may call, the accounts role's new right, where the reset day lives) and the [glossary](../../glossary.md) ("Reset day change", `reset_day_changes`; "Stretched week").

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard and mouse. Every new screen state gets `expectAccessible()`.

| Criterion | Rule and data tests | Server tests | Browser tests, phone and desktop |
|---|---|---|---|
| AC-009.1 | Name rules | Add, 8, repeat, ID | List, add, first free colour |
| AC-009.2 | Name rules | Limits, taken, spaces | Button, Enter, Escape, errors |
| AC-009.3 | | Swap in one statement | Free colour, swap words |
| AC-009.4 | Landing index | Move, clamp, renumber | Buttons, focus, drag by mouse and touch |
| AC-009.5 | | Every state moves, count, repeat | Ask, count, Keep it, result |
| AC-009.6 | | Rename and delete refused, database too | No controls, says why |
| AC-009.7 | | | All screens, 8 long names, every set-up |
| AC-009.8 | Refresh list | Delete while sorting | Two browsers |
| AC-009.9 | | Zone rules, today, bring back | Choose, device zone, today words |
| AC-009.10 | Every weekday pair, replace, cancel | Change, replace, cancel | Waiting words |
| AC-009.11 | Weeks, property test | Counting, line, measure | Ready line, finish screen |
| AC-009.12 | Retry keeps its ID | Repeats | Failed save on each part |
| AC-009.13 | | Every route, database | |

## Risks and stop points

| Risk | What we do |
|---|---|
| A reset counts for the wrong week after a change, and spoils the success measure | One function decides the week. A property test checks weeks never overlap or leave gaps. Every 006 test passes unchanged |
| Deleting a place loses or strands a task | One transaction after the account's turn. The database refuses a task pointing at a missing place. Tests cover every state |
| Dragging on a real iPhone feels wrong in a way tests can't see | Buttons always work. The owner tries dragging on their own phone before merging |
| Two devices change places at once | The database rules decide, and the server turns each refusal into words |
| The accounts role gains a right | One column, the zone. A test proves it still can't change the email |

Stop and ask when:

- the design's SQL, rights or rules have to change
- an older test has to change, other than `settings.spec.ts` (task 9) and answers that gain a field
- a 006 reset or week test fails after task 3
- dragging can't be made to work on the phone set-ups without a package
- eight places don't fit on a screen without a change to how it looks beyond spacing and wrapping
- a privacy test fails for a reason you can't explain
- you want a new package
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
