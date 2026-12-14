# 005 Dates: design

The parts every task in the [plan](plan.md) shares. Read it before the first task. It builds on the [design of 004](../004-projects/design.md).

## Database

`migrations/0006_dates.sql`. This exact SQL, and its Undo, was run against the preview's PostgreSQL on 2026-12-14, in a throwaway database that already held tasks. Each constraint refused what it should.

```sql
-- Due and bring back dates (R-009). Plain days, with no time and no time zone.
-- Only adds columns, rules and an index. Every task already saved stays as it is, with no dates.
alter table tasks
  add column due_on date,
  add column bring_back_on date,
  add constraint due_on_fits check (due_on between '2000-01-01' and '2099-12-31'),
  add constraint bring_back_on_fits check (bring_back_on between '2000-01-01' and '2099-12-31'),
  add constraint unsorted_has_no_dates check
    (state <> 'unsorted' or (due_on is null and bring_back_on is null)),
  add constraint with_others_has_no_bring_back check
    (state <> 'with_others' or bring_back_on is null);
create index tasks_bring_back on tasks (account_id, bring_back_on) where bring_back_on is not null;
grant update (due_on, bring_back_on) on tasks to taskapp_product;

-- Undo
revoke update (due_on, bring_back_on) on tasks from taskapp_product;
alter table tasks drop column due_on, drop column bring_back_on;
```

- Days come back from the database as plain text such as `2026-12-20` (`db/connect.ts` already does this), so they compare as text.
- The glossary names are `due_on`, `bring_back_on`, `dueOn` and `bringBackOn`.

## Today

Only the server knows which day it is, because a phone can be set to another time zone. One function runs on every task and project route, straight after the sign-in check.

`startsToday(deps)` in `src/server/http/today.ts` is a `preHandler`. Register it as `preHandler: [guard, startsToday(deps)]` on every route in `task-routes.ts` and `project-routes.ts`. It:

1. works out `request.today` with `accountTimeZone` and `localDay`, and keeps `request.timeZone` for the handlers that use it. Decorate both, as `accountId` is. Handlers stop working today out for themselves
2. runs `bringBackForAccount` (below)
3. sets the answer header `taskapp-today: 2026-12-14`

Fastify skips it when the sign-in check has already answered. `GET /api/places` and the session routes don't need it.

In the browser, `request.ts` passes that header to `src/web/data/today.ts`, a small store with `useToday()`. Before the first answer it falls back to the device's own day. When the day changes while the app is open, `app.tsx` calls `refreshAfterChange`, so every list moves together. Lists already reload every 60 seconds while visible, which is what AC-005.11 relies on.

## Bringing a Later task back

`src/server/features/tasks/bring-back.ts` is the only place that does it:

```ts
/** Inside a transaction that names the account. Returns how many tasks became loose ends. */
bringBackDue(product, { today, now }): Promise<number>
/** For startsToday: its own transaction. Looks first, and takes the account's turn only if needed. */
bringBackForAccount(withAccount, accountId, { today, now }): Promise<void>
```

- **Which tasks:** `state = 'later'`, `bring_back_on <= today`, and not in a project whose state is `later`.
- **Look without a lock, then `takeTurn`, then select again `for update`.** The second look is what makes it happen once. Tried with four requests at the same moment over 500 tasks: one did all 500, the others none, in 0.2 seconds. With nothing waiting it costs about half a millisecond.
- **Each becomes** `unsorted`, with `place_id`, `project_id`, `due_on`, `bring_back_on`, `last_change_id`, `words_before_sort` and `note_before_sort` null. `created_at` doesn't change, so it keeps its old position. A null change ID is what makes an older Undo say "changed".
- **Its note** comes from `returnedNote()` in `src/shared/dates.ts`: the line, a blank line, then the old note. The line is "Was due 20 Jan 2027, in project Garden fence", or only the part that applies. With neither, or if the note would pass `noteLimit`, the note stays as it was. Years always show here.

It also runs inside two other changes, in the same transaction, after the new state is saved: a project becoming active (moved or restored), and a Later task restored from Trash.

A Ready task isn't touched on its day. It's hidden while `bring_back_on > today`, and shows when that stops being true.

## Rules

Pure functions in `src/shared/dates.ts`, tested beside it. They take today as an input.

| Function | Does |
|---|---|
| `isRealDay(text)` | `YYYY-MM-DD`, a day that exists, 2000 to 2099 |
| `dueWords(dueOn, today)` | `{ text, kind: "overdue" \| "today" \| "later" }`, worded as in the requirements |
| `bringBackWords(on, today)` | "back tomorrow", "back Friday", "back 12 Jan". For a day that has come, "back when its project is active", which only a Later task in a Later project can show |
| `shortDay(day, today)` | "4 Dec", with the year if it isn't this year |
| `dueMark(tasks, today)` | "1 overdue", "2 due today", "1 overdue, 2 due today" or null, for a closed place |
| `isComingBack({ state, bringBackOn }, today)` | Ready or Later, with a day after today |
| `checkDates({ dueOn, bringBackOn, today })` | `{ dueOn?: "not_a_day", bringBackOn?: "not_a_day" \| "not_future" \| "after_due" }` |
| `returnedNote({ note, dueOn, projectName })` | Above |

- `not_future`: the day is today or earlier. `after_due`: due is today or later, and bring back is after it. The same day is allowed. An overdue due date never clashes.
- `compareReady` in `ready.ts` compares `dueOn` first, earliest first and none last, then `readySince`, then ID. That order alone gives overdue, due today, later, none.
- `projectLine` gains "1 coming back", used when none are ready or with others.

## What each change does to the dates

| Change | Due | Bring back |
|---|---|---|
| Card: File it, for Me | As on the card | As on the card |
| Card: File it, for Someone else | As on the card | None. 422 `not_allowed` if sent |
| Card: Keep for later, Already done | As on the card | As on the card, only for Me |
| Card: Delete, and Undo | None | None |
| To Ready: Make ready, Reopen, Take it back | Kept | Cleared. The answer has `droppedBringBackOn` if it was after today |
| To With others | Kept | Cleared, with `droppedBringBackOn` as above |
| To Later | Kept | Kept only if after today. **An old one must be cleared, or the task would go straight back to Unsorted** |
| To Done or Trash, and a tick and its Undo | Kept | Kept |
| Restore from Trash | Kept | Kept. Then `bringBackDue` if it's Later |
| Finish, delete, move or restore a project | Kept | Kept. Then `bringBackDue` if the project became active |

## Requests

| Route | Change |
|---|---|
| `GET /api/tasks?state=coming_back` | New list: `isComingBack` tasks, without those in a Later project. By bring back day, then due (none last), then caught, then ID |
| `GET /api/tasks?state=ready` | Leaves out tasks that are coming back. Adds `dueOn` |
| Other lists, one task, a project's tasks | Add `dueOn` and `bringBackOn` |
| `GET /api/tasks/counts` | Adds `comingBack`. Same rows as the list |
| `GET /api/projects` | `ready` leaves out coming back tasks, and `comingBack` counts Ready and Later ones |
| `POST /api/tasks/:id/sort` and `/move` from a card | Take `dueOn?` and `bringBackOn?`. 422 fields from `checkDates`. `/move` ignores them when the task isn't a loose end, or goes to Trash |
| `PATCH /api/tasks/:id` | Takes `dueOn?`, `bringBackOn?` (or null) and `openedAs?`. Adds `droppedBringBackOn` |
| `POST /api/tasks/:id/move` | Also takes `openedAs?`. Adds `droppedBringBackOn` |
| `POST /api/tasks/:id/restore` | Adds `comingBackOn` (a day, or null) and `returned: true` if it went to Unsorted |
| `POST /api/projects/:id/move` and `/restore` | Add `returned`, how many went to Unsorted. A repeat answers 0 |

- **`bringBackOn` in an answer is null for a Ready task whose day has come.** A Later one always says its day, so it can be changed inside a Later project.
- **`openedAs`** is the state the screen had. If that wasn't `unsorted` and the task now is, nothing is saved: 409 `came_back`. The sort card never sends it.
- **PATCH rules.** Bring back is `not_allowed` unless the task is Ready or Later. Due is `not_allowed` for a loose end or in Trash. If bring back is sent, check it against the due date that will be saved. If only due is sent, and it's before a bring back day that's still ahead, clear bring back and answer `droppedBringBackOn`.
- A restored task that returned gets the restore's change ID again, so a retry isn't called "changed elsewhere".

## Typing a date

Both screens use the browser's own `<input type="date">`, with `min` and `max`. Tried on 2026-12-14 in all three engines with the keyboard:

- While a year is being typed, the field reports **real but wrong days**, such as 0120-02-01. So never judge or clear anything on each key. Judge when the field loses focus, and when saving.
- A half-typed date gives an empty value with `validity.badInput` true. Saving it as "no date" would lose it silently, so read `badInput` too, on `input`, `keyup` and `blur`.

`src/web/data/date-draft.ts` holds the rules for both screens, with no screen in it:

```ts
type DateDraft = {
  due: string; bringBack: string;          // "" is none
  dueBad: boolean; bringBackBad: boolean;  // half typed
  lastChanged: "due" | "bringBack" | null;
  droppedBringBack: string | null;         // the day just removed, for the message
};
```

- `setDue`, `setBringBack`: store the value, `badInput` and `lastChanged`. Setting bring back clears the message.
- `settle(draft)`: if due was changed last, both are real days, and due is before bring back, it empties bring back and remembers the day. Called when Due loses focus, when the card goes back to Me, and first thing on saving. **If settling while saving removes a date, stop, show the message, and let the next press save.** That is AC-005.7's "says so before I save".
- `check(draft, { today, allowBringBack })`: `checkDates`, plus `not_a_day` for a half-typed field. With `allowBringBack` false it ignores that side.

`src/web/ui/date-fields.tsx` shows them: Due, Bring back on, a real "Remove" button beside each that has something in it, a hint, the error and the message. It knows nothing about tasks.

| Where | Words |
|---|---|
| Hint, will be Ready | It stays out of Ready until that day. |
| Hint, Later | It comes back to Unsorted that day, to sort again. |
| Hint, on a card | It stays out of sight until that day. |
| `not_a_day` | Enter a real day between 2000 and 2099. |
| `not_future` | Choose a day after today. |
| `after_due` | It's due before that day. Choose an earlier day, or change the due date. |
| Due moved earlier | It's due before 12 Jan, so it won't come back then. |
| Card set to Someone else | Someone else will have it, so it won't come back on 12 Jan. |
| `droppedBringBackOn`, now Ready | It's ready now, so it won't come back on 12 Jan. |
| `droppedBringBackOn`, handed over | It's with Sam, so it won't come back on 12 Jan. |
| `comingBackOn` | It's in Coming back until 12 Jan. |
| `returned` for a task | Its day has come, so it's in Unsorted. |
| `returned` for a project | 2 tasks' day has come, so they're in Unsorted. (1 task's day has come, so it's in Unsorted.) |
| `came_back` | Its day came, so it's back in Unsorted. Nothing was saved. |

The hint on a card covers both because "File it" and "Keep for later" end differently. After filing, the notice says which: "Filed in Errands, back Friday." or "Kept for later, back Friday."

## Browser

| File in `src/web` | Job |
|---|---|
| `data/today.ts`, `data/date-draft.ts`, `ui/date-fields.tsx` | Above |
| `ui/date-words.tsx` | Due and bring back words for a row. Overdue is bold in the red already used for "Stuck", and always says "overdue" |
| `features/lists/coming-back.tsx` | `/coming-back`, built on `ListScreen` with state `coming_back` |
| `data/sort-session.ts` | The card holds a `DateDraft`, also in `LastFiled`, so Undo brings it back. `changed()` counts it. `today` is passed in, like `now` |

- **Sort card.** "Add a date" is a button with `aria-expanded`, after the project. It opens the fields, which stay open while either has something in it. The next card starts closed. `quick()` for Later and Done checks dates too, because it saves them. Errors join the focus order after the project name.
- **After filing a task that is coming back,** `sorting.ts` must not add it to the cached Ready list.
- **Task page.** The dates are after the project, and "Save changes" saves them. `openedAs` is the state when the form opened, updated after each successful move or restore. On `came_back` the typed words stay on screen, with a link to Unsorted.
- **Ready.** Due words go under the project. On a phone, a closed place shows `dueMark` before its count, inside the button, so it's read out. It leaves out tasks that are ticked.
- **Coming back.** "Edit" is its only action. Each row says the day, then "in Ready" or "to sort again", then due and project. Links pass `state: { from: "/coming-back" }`. `task-page.tsx` closes to there, also for a Ready task that's still hidden, and its side list shows the same list.
- **Project page.** Groups: Ready, With others, Coming back, Later, Done. Each task shows once. For a project in Later, a task whose day has come stays in Later.
- **Focus.** If the task someone returns from has left the list, focus goes to the list's heading. Do this in `ready.tsx`, `list-screen.tsx` and `project-page.tsx`.
- **More.** "Coming back" is between Later and Done. Add its address to the list in `app-layout.tsx` that remembers where you came from.
- **`whats-next.ts`, `project-row.tsx`, `orderProjects` and `project-page.tsx`** pass a fixed `comingBack: 0` today. All four must pass the real number, or a project that isn't stuck will be called stuck.

## Tests and the calendar

- Server tests set `now`, as today, and use real zones: New York and London for clock changes, and Cairo, where some days start at 01:00.
- Browser tests share one server, so its clock can't move. `tests/browser/server.ts` gains two test-only routes after `buildServer`, using the owner role: `POST /test/dates` sets a task's dates to any day, and `POST /test/time-zone` changes an account's zone. They never exist in the product.
- A day can pass for real: sign up in `Pacific/Pago_Pago`, then switch the account to `Pacific/Kiritimati`, 25 hours ahead.
- Browser tests work days out from the `taskapp-today` header, never from the computer's clock, so they also pass at midnight.
