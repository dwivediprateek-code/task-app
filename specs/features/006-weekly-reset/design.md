# 006 Weekly reset: design

The parts every task in the [plan](plan.md) shares. Read it before the first task. It builds on the designs of [004](../004-projects/design.md) and [005](../005-dates/design.md).

## The idea

**The answer is the change itself.** Marking a task done in step 4 uses the same request as the With others list. The reset then looks at what is still left. Only two answers change nothing on their own, "Still waiting" and "Keep", so only those are saved by the reset.

**A step is clear when the server agrees.** The browser asks to clear it once nothing is left. The server checks, saves the result, and opens the next step that has something in it.

**Reading never changes anything.** Opening the screen, or Ready asking about the reminder line, can't move or finish a reset.

## Database

`migrations/0007_weekly_reset.sql`. This exact SQL, and its Undo, was run against the preview's PostgreSQL on 2026-12-14, in a throwaway database that already held 2,000 tasks. Each constraint refused what it should, the second account saw nothing, deleting a task removed its item, and five starts at the same moment made one reset.

```sql
-- The weekly reset (R-010): resets, the items fixed for steps 4 and 5, and the weeks that count.
-- Only adds columns and tables. Every task and project already saved stays as it is, never looked at.
alter table tasks add column last_looked_at timestamptz;
alter table projects add column last_looked_at timestamptz;
grant update (last_looked_at) on tasks to taskapp_product;
grant update (last_looked_at) on projects to taskapp_product;

create table resets (
  id uuid primary key,
  account_id uuid not null references accounts on delete cascade,
  started_at timestamptz not null,
  -- One result for each step, in order. The current step is the first that is still to_do.
  results text[] not null default '{to_do,to_do,to_do,to_do,to_do}',
  finished_at timestamptz,
  -- The first day of the week it counted for, or null if it doesn't count.
  week_starts_on date,
  unique (account_id, id),
  constraint reset_has_five_results check
    (cardinality(results) = 5 and array_position(results, null) is null
      and results <@ array['to_do', 'clear', 'nothing', 'skipped']),
  constraint reset_finished_has_no_step_left check
    (finished_at is null or not results && array['to_do']),
  constraint reset_counts_when_all_clear check
    ((week_starts_on is not null)
      = (finished_at is not null and not results && array['to_do', 'skipped']))
);
create index resets_by_start on resets (account_id, started_at desc);
create index resets_by_week on resets (account_id, week_starts_on) where week_starts_on is not null;

create table reset_items (
  account_id uuid not null references accounts on delete cascade,
  reset_id uuid not null,
  step smallint not null check (step in (4, 5)),
  position int not null,
  task_id uuid,
  project_id uuid,
  answered_at timestamptz,
  primary key (reset_id, step, position),
  foreign key (account_id, reset_id) references resets (account_id, id) on delete cascade,
  foreign key (account_id, task_id) references tasks (account_id, id) on delete cascade,
  foreign key (account_id, project_id) references projects (account_id, id) on delete cascade,
  constraint reset_item_is_one_thing check (num_nonnulls(task_id, project_id) = 1),
  constraint reset_item_project_is_later check (project_id is null or step = 5)
);
create index reset_items_by_task on reset_items (account_id, task_id) where task_id is not null;
create index reset_items_by_project on reset_items (account_id, project_id)
  where project_id is not null;

create table reset_settings (
  account_id uuid primary key references accounts on delete cascade,
  -- The week the first loose end was sorted in, remembered even if that task is deleted.
  first_week_starts_on date,
  dismissed_week_starts_on date
);

alter table resets enable row level security;
alter table reset_items enable row level security;
alter table reset_settings enable row level security;
create policy own_account on resets to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
create policy own_account on reset_items to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
create policy own_account on reset_settings to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
grant select, insert on resets, reset_items, reset_settings to taskapp_product;
grant update (results, finished_at, week_starts_on) on resets to taskapp_product;
grant update (answered_at) on reset_items to taskapp_product;
grant update (first_week_starts_on, dismissed_week_starts_on) on reset_settings to taskapp_product;

-- Undo
drop table reset_items, resets, reset_settings;
revoke update (last_looked_at) on tasks from taskapp_product;
revoke update (last_looked_at) on projects from taskapp_product;
alter table tasks drop column last_looked_at;
alter table projects drop column last_looked_at;
```

- **`results` is the whole progress.** The current step is the first `to_do`. `nothing` means it cleared itself because there was nothing to show. With no `to_do` left and something `skipped`, the reset waits at the question in AC-006.8.
- **Unfinished** means `finished_at` is null and `started_at` is less than 7 × 24 hours ago. An older one is left as it is and never shown again.
- **`last_looked_at`** is set by "Keep", and whenever a task or project is moved to Later: `moveTask` and `moveProject` with `to: "later"`, which includes "Keep for later" on a card. Restoring from Trash doesn't set it. It never changes `last_change_id` or `updated_at`, so an Undo elsewhere still works.
- **`first_week_starts_on`** is set once, in the same transaction as the card, by `sortTask` and by `moveTask` from Unsorted. All four buttons on the card count as sorting. Use `on conflict (account_id) do update` with `coalesce`, so it's never overwritten.

## Parts of the server

| Area in `src/server/features` | Does | May use |
|---|---|---|
| `resets` (new) | Its three tables only: find the unfinished one, save results, items, weeks, settings | `shared`, `server/db` |
| `tasks`, `projects` | Keep every query on their own tables. New: `tasks/reset-lists.ts`, `projects/look-at.ts` | `tasks` may now call `resets`, for the first week only |
| `reset-steps` (new) | Everything that needs a reset and tasks together: start, view, clear, answer, finish, summary | `resets`, `tasks`, `projects`, `project-changes` |

Take `projectSummaries(product, today)` out of `listProjects`, so step 3 and the finish screen use the same order and the same "stuck".

Every change starts with `takeTurn`. The sign-up moment comes from the accounts connection, through a new `signedUpAt` beside `accountTimeZone`. All routes use `[guard, startsToday(deps)]`.

## What each step asks the server

| Step | Left | Chosen |
|---|---|---|
| 1 | Loose ends | Live |
| 2 | None: clear only when pressed. `nothing` if all three groups are empty | Live |
| 3 | Active projects that are stuck, in the Projects order | Live |
| 4 | Items not answered, whose task is still With others, handed over on or before today − 7, and not in a Later project | When the step first opens. `handed_over_on`, then caught, then ID |
| 5 | Items not answered, still in Later, not looked at since the reset started, and for a task not in a Later project | When the step first opens. Never looked at first, then longest ago, then caught, then ID. Tasks and projects together, 10 at most |

Steps 4 and 5 choose only if the reset has no items for that step yet, so skipping and coming back keeps the list and its answers. The "still in" rules are what make an answer on another device, or on another screen, count.

`settle(product, reset)` runs after a start, a clear, a skip and a redo, in the same transaction. It loops: take the first `to_do`; for step 4 or 5 choose its items; if nothing is left, save `nothing` and go on; otherwise stop. With no `to_do` left, it finishes the reset if nothing is `skipped`.

Finishing sets `finished_at` and `week_starts_on = weekStart(today)`, with today from the request.

## Requests

| Route | Does | Refuses |
|---|---|---|
| `GET /api/resets` | The view below | |
| `GET /api/resets/summary` | `{ line: "due" \| "carry_on" \| null, finished: { weeks, of } \| null }` | |
| `POST /api/resets` `{ id }` | Starts one, 201. If one is unfinished, answers with it, 200, whatever the ID | 422 |
| `POST /api/resets/:id/steps/:step` `{ result: "clear" \| "skipped" }` | Saves it, settles, answers `{ view, movedOn }` | 409 `not_clear`, `ran_out`, `ended` |
| `POST /api/resets/:id/answers` `{ step, itemId }` | "Still waiting" or "Keep". Keep also sets `last_looked_at`. A repeat, or an item no longer in its list, is fine and changes nothing | 404 for an item not in this reset, 409 `ran_out`, `ended` |
| `POST /api/resets/:id/redo` | Every `skipped` becomes `to_do`, then settles | 409 `ran_out`, `ended` |
| `POST /api/resets/:id/end` | Ends without counting, only when no `to_do` is left | 409 `not_clear`, `ran_out` |
| `POST /api/resets/dismiss` | Hides the line for this reset week. Answers the summary | |
| `POST /api/projects/:id/steps` | Takes `withWhom` instead of `placeId`, never both. Makes a With others task handed over today | As now, and 422 `withWhom` |

- **Steps are safe to send twice.** First look at the saved result: if it's already what was asked (`nothing` counts as clear), answer the view, even if the reset has since finished. Only then check ended, ran out and the current step. If the current step is a different one, change nothing and answer with `movedOn: true`.
- **Someone else's reset** is 404 `not_found` on every route.
- Every answer except the summary carries the whole view, so the screen needs no second request.

```ts
type ResetView = {
  week: { startsOn: string; nextStartsOn: string; counted: boolean };
  reset: null | {
    id: string;
    results: StepResult[];                 // always five
    at: 1 | 2 | 3 | 4 | 5 | "skipped";     // "skipped": only skipped steps remain
    left: number;                          // 0 for step 2 and "skipped"
    weeks: null | { overdue: WeekTask[]; ahead: WeekTask[]; done: WeekTask[] };  // step 2
    projects: null | StuckProject[];       // step 3: id, name, doneWhen
    items: null | ResetItem[];             // steps 4 and 5, only those left
  };
  ended: null | { id: string; weekStartsOn: string | null; alreadyCounted: boolean };  // the latest
  now: { looseEnds: number; stuck: number };
};
```

A `ResetItem` is a `ListItem` (from `list-state.ts`) with `projectStuck: boolean`. A `WeekTask` has `id`, `words`, `state`, `withWhom`, `projectName`, `dueOn`, `bringBackOn` and `day`.

## Rules

Pure functions, tested beside their files. They take today as an input.

| `src/shared/reset-weeks.ts` | Does |
|---|---|
| `resetDay` | 7, Sunday, as Temporal counts. Feature 009 makes it a setting, so every function takes it as an input |
| `weekStart(day, resetDay)`, `nextWeekStart` | The reset day on or before a day, and the one after |
| `firstLineDay(signedUpOn, resetDay)` | The first reset day after that day, never the same day |
| `resetLine({ today, signedUpOn, counted, dismissedWeek, unfinished, resetDay })` | `"due"`, `"carry_on"` or null |
| `resetsFinished({ firstWeek, thisWeek, countedWeeks })` | `{ weeks, of }`: `of` is 1 to 6, this week included. Weeks before the first don't count. Null with no first week |
| `finishedWords` | "Resets finished: 4 of the last 6 weeks", "2 of 3 weeks", "0 of 1 week" |
| `weekdayDay(day, today)` | "Sunday 20 December", with the year if it isn't this one |

| `src/shared/reset-steps.ts` | Does |
|---|---|
| `currentStep(results)`, `stepTitles` | Above |
| `groupTwoWeeks(tasks, today)` | Overdue: due before today, oldest first. Ahead: the earlier of due and bring back, from today to today + 7. Done: from today − 7, newest first. Each task once, overdue wins |
| `becameStuck({ before, after })` | True only if it's stuck now and wasn't, or is newly active |

Rows for `groupTwoWeeks` leave out every unfinished task in a Later project.

## Screens

| Address | Phone | Desktop |
|---|---|---|
| `/reset` | The list of steps, with "Start", "Carry on" or the finish screen. Menu, no catch box | The same list, with the catch box |
| `/reset/step` | The current step, filling the screen, with no menu | The list beside the current step |

Pressing "Start" or "Carry on" opens `/reset/step`. "Stop" returns to `/reset`, and so does Back on a phone. Beside an open step the list has no "Carry on" (D-126).

| File in `src/web` | Job |
|---|---|
| `data/resets.ts`, `data/use-reset.ts` | Requests, and the queries `["resets", accountId, "view"]` and `["resets", accountId, "summary"]`. Both refresh every 60 seconds while visible. Add `["resets", accountId]` to `refreshAfterChange`, and `["resets"]` to `forgetAccountLists` |
| `data/reset-changes.ts` | One change at a time. Puts the answered view in the cache and refreshes the summary. A start keeps its ID for a retry. `forget()` on sign-out and on another account |
| `features/reset/` | The screen, one file for each step, and the finish screen |
| `features/ready/reset-line.tsx` | The line under Ready's heading, also when nothing is ready. It shows nothing while loading or if its request fails |
| `app/app.tsx` | Puts the sort card into step 1. **Screens can't import each other** (`.dependency-cruiser.cjs`), so `WeeklyReset` takes it as a prop |

- **Clearing.** When the view says `left: 0` in steps 1, 3, 4 or 5, and no question is open and nothing is saving, the screen sends `clear`. On `not_clear` it loads the view again and carries on. If it fails, it says "Not saved" with "Try again". Never send it from `/reset` on a phone, from Ready, or while the page is hidden.
- **Step 1.** `Sorting` gains one optional prop, `reset: { onStop, onSkipStep, onAllSorted }`. With it, the heading is the step's title, "Stop" calls `onStop`, and the ending has "Sort the rest" (`sortRest`) and "Skip this step", with no link to Ready. "Skip this step" is also under the open card's fields, and asks first if the card changed. `onAllSorted` fires only with no card, nothing left, nothing waiting to save and nothing saving. Without the prop nothing changes. `app.tsx` closes the sort session when the address leaves both `/sort` and `/reset…`, and also when it goes from one to the other.
- **Step 3.** `ui/step-form.tsx` gains an optional "Who", with Me and Someone else as on the sort card, which swaps the place for a name and the label for "What you're waiting for". `step-drafts.ts` keeps both sides, and never sends the hidden one. Skipped projects are remembered only while the step is open.
- **Steps 4 and 5.** One item at a time, with the first one left shown. Actions reuse `taskChanges`, `projectChanges`, `PlacePicker` and `ChoiceDialog`, and the same messages as With others and Later. `wrong_state`, `changed` and `not_found` mean it was answered elsewhere: say so and load the view.
- **What's next (AC-006.11).** Don't reuse Ready's panel, which is built to wait its turn and ignore early presses. After an answer on an item with a project, or a project made active, load the projects afresh. If `becameStuck`, show the step 3 form with "Project finished" and "Not now" before the next item. Use the item's `projectStuck` as `before`.
- **What happened (AC-006.12).** One line with `role="status"`, kept until the next answer: "Call Sam is done. Open". Links pass `state: { from: "/reset/step" }`. `task-page.tsx` already closes to `from`. `project-page.tsx` must use it too, for its Back link and after finishing or deleting. For the last card of step 1, add `lastFiled: { id, words } | null` to the sort snapshot and read it before the session closes.
- **Finish screen.** Show it when the view's reset goes from the one on screen to null and `ended.id` is that one, so a second device shows it too. Opened later, or after going anywhere but a task or project, `/reset` shows the start screen.
- **Moved on elsewhere.** If the step changes and this screen didn't ask for it, say "This reset moved on somewhere else." If the item or project in front goes without an answer from here, say "It was answered somewhere else. Here the step is now." and close any question about it.
- **Try again** always sends the same answer, about the same item. It goes when that item, or that step, is no longer in front.
- **Focus** goes to the heading of each new step and each new item, never to a button that does something.

## Words

| Where | Words |
|---|---|
| Not started | Five short steps. You can stop at any point and carry on within 7 days. **Start** |
| Counted already | This week's reset is done. The next one is Sunday 20 December. **Start another** |
| Part way | Step 3 of 5. Your place is saved. **Carry on** |
| A step in the list | Done · Nothing to do · Skipped · Now · (none for to come) |
| Beside "Skip this step" | It won't count unless you come back to it. |
| Step 1, unsaved | 1 thought is still waiting to save. |
| Step 2, none in a group | Nothing overdue. · Nothing in the next week. · Nothing done last week. |
| Step 3, only skipped left | 1 project is still stuck. **Go back to it** · **Skip this step** |
| Step 4 | With Sam since 4 Dec. **Still waiting** · **Done** · **Take it back** |
| Only skipped steps remain | You skipped 2 steps: (titles). Do them now and this reset counts. **Do them now** · **End without counting** |
| Finished, counted | You're reset. It counts for the week of Sunday 13 December. The next one is Sunday 20 December. **See what's ready** |
| Finished, week already counted | You're reset. The week of Sunday 13 December was already counted. |
| Ended without counting | Reset ended. It doesn't count, because you skipped (titles). |
| Finished, but not everything | 1 new loose end. · 1 project is stuck. (each a link) |
| Start failed | Not started. Nothing has changed. **Try again** |
| Not this week failed | Not saved. The line is still here. **Try again** |
| Place gone | That place is no longer there. Choose another. |
| Ran out | This reset ran out, because it started more than 7 days ago. **Start** |
| Ready | Time for your weekly reset · Carry on with your weekly reset · button **Not this week** |

Screen readers hear each button with what it's about, such as "Done, Call Sam".

## Tests and the calendar

- Server tests set `now`, and use Sunday 13 December 2026 as the week. Cover Saturday 23:59 and Sunday 00:00 in New York, London and Cairo.
- `tests/browser/server.ts` gains to its test-only routes: `/test/dates` takes `handedOverOn` and `lastLookedAt`, and a new `POST /test/reset-state` sets the sign-up day, the first week, when a reset started, and counted weeks to add. They never exist in the product.
- Browser tests work out the week from `todayOn()`, never from the computer's clock, so they pass on any weekday.
