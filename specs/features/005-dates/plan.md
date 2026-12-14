# 005 Dates: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests, wording and browser rules are in the [design](design.md). In short:

1. **Two plain days on each task.** No times and no time zones are stored.
2. **The server says what day it is,** in the account's time zone, with every answer. The phone never guesses.
3. **A hidden Ready task is only left out of the list.** Nothing happens to it on its day, so nothing can go wrong.
4. **A Later task returns when its account next asks for anything.** It happens once, with no timer to miss, and works after the computer was off.
5. **The browser's own date fields,** with one set of rules for the card and the task page.

## Alternatives rejected

- **A nightly job to bring tasks back.** It would miss nights when the computer is off, and need one midnight per time zone.
- **Working out today on the device.** A phone set to another country would show the wrong day.
- **Storing "hidden" or "overdue".** They would be wrong the moment the day changes.
- **A date picker package.** Another dependency, and worse with a phone or a screen reader than the built-in one.
- **Checking dates on every key.** Browsers report wrong days while a year is being typed.
- **No new packages.**

## Data and API changes

`migrations/0006_dates.sql` adds two columns, four rules, an index and grants. Existing tasks aren't altered. Going back: run its Undo part as the owner role and remove the `0006` migration row. That loses the dates, but no task. Tasks that already returned to Unsorted stay there.

The routes are in the [design](design.md#requests). The existing ones only gain fields.

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [x] 1. **The columns** (AC-005.12). `migrations/0006_dates.sql` exactly as in the design, `db/tables.ts`. Tests in `database-rules.test.ts` and `account-separation.test.ts`: each constraint, and another account's dates.
- [x] 2. **Shared rules** (AC-005.1, AC-005.4, AC-005.7, AC-005.11). `src/shared/dates.ts`, and due order in `ready.ts`. Rule tests: every row of the wording table, year ends, 29 February, each clash, a full note, and order for a mix of dates. Older `ready.test.ts` tasks gain `dueOn: null`.
- [x] 3. **Today, and tasks that return** (AC-005.3, AC-005.4, AC-005.10, AC-005.11). `http/today.ts`, `tasks/bring-back.ts`, both route files. Tests in a new `tests/server/dates.test.ts`, setting dates through the owner role: once with requests at the same moment, after days off, note line, old position, a Later project waits, second account untouched, an older Undo refused, midnight, clock changes, Cairo.
- [x] 4. **Dates on a card, on the server** (AC-005.2, AC-005.7). `sort-task.ts`, `move-task.ts`, `undo-card.ts`. Tests: each button, each refusal, a retry with other dates, Undo.
- [x] 5. **Changing dates on a task, on the server** (AC-005.6, AC-005.7, AC-005.12). `edit-task.ts`, `get-task.ts`. Tests: each state allowed or refused, two devices, a due date moved earlier, `came_back`.
- [x] 6. **Dates when a task moves, on the server** (AC-005.8). `move-task.ts`, `restore-task.ts`, `undo-finish.ts`. Tests: every row of the design's table, above all Ready with an old date, then kept for later, stays in Later.
- [x] 7. **Lists and counts, on the server** (AC-005.1, AC-005.3, AC-005.5). `list-ready.ts`, `list-state.ts`. Tests: hidden until the day, order, `coming_back`, counts match lists, tasks in a Later project left out.
- [x] 8. **Projects and dates, on the server** (AC-005.9, AC-005.10). `project-tasks.ts`, `project-changes/`. Tests: counts, not stuck, groups and order, `returned` on Make active and restore, finishing counts coming back tasks.
- [x] 9. **Logs** (non-functional). `logs.test.ts`: no date on any route, including a 500.
- [x] 10. **The browser's data layer** (AC-005.2, AC-005.7, AC-005.11). `today.ts`, `date-draft.ts`, `request.ts`, the wider shapes in `tasks.ts` and `projects.ts`, `changes.ts`, `project-changes.ts`, `sorting.ts`, `ticking.ts`, `whats-next.ts`. Sign-out forgets today. Tests: every draft rule, half-typed dates, a day change refreshes once.
- [x] 11. **Browser test helpers.** The two test-only routes in `tests/browser/server.ts`, and `setDates`, `changeTimeZone` and `todayOn` in `setup.ts`. A server test proves `buildServer` has no `/test` route.
- [x] 12. **The date fields, on the task page** (AC-005.6, AC-005.7, AC-005.8, AC-005.12). `ui/date-fields.tsx`, `task-page.tsx`. Browser tests: set, change, remove, typed and half typed, each refusal, due moved earlier, each message, failed and tried again, came back while open.
- [x] 13. **Ready** (AC-005.1, AC-005.3). `ui/date-words.tsx`, `ready.tsx`, `tick-row.css`. Browser tests: order, words, a closed place on a phone, a task appearing on its day, focus when a task has left.
- [x] 14. **Coming back, and dates in the other lists** (AC-005.5, AC-005.8). `features/lists/`, `more.tsx`, `app.tsx`, `app-layout.tsx`, `task-page.tsx`. Browser tests: order, where each returns, also in Later, empty, failed load, count on More, open and close, no "overdue" in Done or Trash, restore messages.
- [x] 15. **Projects** (AC-005.9, AC-005.10). `project-row.tsx`, `project-page.tsx`, `later.tsx`, `trash.tsx`. Browser tests: "1 coming back", the group, "What's next?" not asked, what Make active says.
- [x] 16. **The card** (AC-005.2, AC-005.7). `sort-session.ts`, `sorting.tsx`. Session and browser tests: each button, to Someone else and back, digits don't choose a place, leaving asks, Undo, the next card starts closed, "File it" in reach on a phone.
- [x] 17. **Midnight and travel** (AC-005.11). Browser tests: a list left open while the day changes, with half-typed words kept, and a device in another zone.
- [x] 18. **Everything together.** Extend `whole-journey.spec.ts`: sort with dates, put away, the day comes, sort again, tick. Time Ready with 2,000 dated tasks beside 2,000 without. Update `CHANGELOG.md`, `specs/architecture.md` and the [glossary](../../glossary.md) ("Coming back", `coming_back`; "Today", `request.today`).

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard and mouse. Every new screen state gets `expectAccessible()`.

| Criterion | Rule and session tests | Server tests | Browser tests, phone and desktop |
|---|---|---|---|
| AC-005.1 | Order, words, mark | Order | Order, words, closed place on a phone |
| AC-005.2 | Draft, card, Undo | Each button, refusals, retry | Fields, switching, digits, leaving, Undo |
| AC-005.3 | | Hidden, then shown; counts | Appears on its day, and when removed |
| AC-005.4 | Note line | Once, after days off, old position | Hint, Unsorted on the day, its note |
| AC-005.5 | | List, order, counts | List, empty, failed, open and close |
| AC-005.6 | | Each state | Set, change, remove, focus |
| AC-005.7 | Every clash | Every refusal | Typed, half typed, refused, message |
| AC-005.8 | | Each row of the table | Each message, Done and Trash words |
| AC-005.9 | Line, stuck, What's next | Counts | Line, group, not asked |
| AC-005.10 | | Waits, then `returned` | Nothing shows, then the message |
| AC-005.11 | Year ends, 29 February | Midnight, clock changes, zones | Left open, another zone |
| AC-005.12 | Retry keeps its ID | Two devices, came back, second account | Failed save, changed elsewhere |

## Risks and stop points

| Risk | What we do |
|---|---|
| The app changes tasks by itself, so a mistake loses a place, project or date without anyone pressing anything | One function does it, under the account's lock. Tests count every other task before and after. Only pretend tasks exist until 008 |
| A task goes straight back to Unsorted because an old date was left on it | The design's table, and its own test in task 6 |
| A task vanishes and the person can't find it | Every hidden task is in "Coming back", and every message says where it went |
| Date fields differ between browsers, above all on a real iPhone | Tested on four set-ups. The owner tries a real phone |
| The card gets too tall for a phone keyboard | Dates stay closed until asked for. "File it" in reach is tested at phone size |

Stop and ask when:

- the design's SQL, grants or the account lock have to change
- a task would return to Unsorted in any case the design doesn't list
- a privacy test fails for a reason you can't explain
- an older test has to change for a reason other than a task or an answer gaining a field
- you want a new package
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
