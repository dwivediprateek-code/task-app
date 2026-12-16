# 009 Places and settings: design

The parts every task in the [plan](plan.md) shares. Read it before the first task. It builds on the designs of [005](../005-dates/design.md) and [006](../006-weekly-reset/design.md).

## The idea

**The database keeps places valid.** Unique names ignoring case, unique colours, the eight known colours, one Anywhere that can't be renamed or deleted. The server checks first to give a clear message, and the database refuses anything that slips past, for example from two devices at once.

**Reset day is a history, not a setting.** Each change is a row: the new day, the first day it starts a week, and the first day of the week it stretches or shortens. One pure function turns that list into "which reset week is this day in". Every place that used the fixed Sunday calls it instead.

**Time zone moves only "today".** Saved dates are plain days and never change. The server already works out today from the account's zone on every request, so saving the zone is enough.

## Database

`migrations/0009_places_and_settings.sql`. This exact SQL, its Undo and a redo were run against the preview's PostgreSQL on 2026-12-15, in a throwaway database built from migrations 0001 to 0008 with two accounts of default places. Swapping two colours and renumbering every position each worked as one statement. A repeated colour, a repeated name in another case, renaming Anywhere, adding a second Anywhere, changing `is_anywhere`, a space at either end, an unknown colour, a change starting on the wrong weekday and a week over 13 days were each refused. Deleting Anywhere and deleting another account's place each deleted nothing. Removing an account still removed its Anywhere.

```sql
-- Changing places (R-004), the time zone (R-009) and the reset day (R-010).
-- Only adds rules, rights and one table. Every place saved so far is one of the five defaults,
-- which already meets each rule.
alter table places
  add constraint place_colour_is_known
    check (colour in ('blue', 'green', 'yellow', 'coral', 'lilac', 'pink', 'aqua', 'sand')),
  add constraint place_name_is_trimmed check (name !~ '^\s' and name !~ '\s$'),
  add constraint anywhere_keeps_its_name check (not is_anywhere or name = 'Anywhere'),
  -- Deferrable, so one statement can swap two colours or renumber every position.
  add constraint place_colour_once unique (account_id, colour) deferrable initially immediate,
  add constraint place_position_once unique (account_id, position) deferrable initially immediate;
create unique index place_name_once on places (account_id, lower(name));
create unique index place_one_anywhere on places (account_id) where is_anywhere;

grant insert, delete on places to taskapp_product;
grant update (name, colour, position, updated_at) on places to taskapp_product;
-- Restrictive, so they narrow own_account: the product never adds or removes an Anywhere.
-- Removing an account still removes its Anywhere, because cascades skip these rules.
create policy no_new_anywhere on places as restrictive for insert to taskapp_product
  with check (not is_anywhere);
create policy anywhere_stays on places as restrictive for delete to taskapp_product
  using (not is_anywhere);

-- R-009: the account's own time zone, changed in Settings. Never the email or password.
grant update (time_zone, updated_at) on accounts to taskapp_accounts;

create table reset_day_changes (
  account_id uuid not null references accounts on delete cascade,
  -- The first day of the first week on the new day.
  starts_on date not null,
  -- 1 is Monday and 7 is Sunday, as Temporal counts.
  day smallint not null check (day between 1 and 7),
  -- The first day of the week that runs until starts_on.
  stretched_from date not null,
  created_at timestamptz not null,
  primary key (account_id, starts_on),
  constraint reset_day_change_starts_on_its_day check (extract(isodow from starts_on) = day),
  constraint reset_day_change_week_length
    check (starts_on > stretched_from and starts_on - stretched_from <= 13)
);
alter table reset_day_changes enable row level security;
create policy own_account on reset_day_changes to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
grant select, insert, delete on reset_day_changes to taskapp_product;

-- Undo
drop table reset_day_changes;
revoke update (time_zone, updated_at) on accounts from taskapp_accounts;
drop policy anywhere_stays on places;
drop policy no_new_anywhere on places;
revoke update (name, colour, position, updated_at) on places from taskapp_product;
revoke insert, delete on places from taskapp_product;
drop index place_one_anywhere;
drop index place_name_once;
alter table places
  drop constraint place_position_once, drop constraint place_colour_once,
  drop constraint anywhere_keeps_its_name, drop constraint place_name_is_trimmed,
  drop constraint place_colour_is_known;
```

The accounts grant line was added after the run. It is one column grant of the same kind as 0008's, and task 1's tests cover it.

Going back loses reset day changes, so weeks fall back to Sundays. No place, task or reset is lost. Places made while 0009 was in force stay, and still meet the old rules.

## Parts of the server

| Area | Holds | New or changed |
|---|---|---|
| `places` | Reading, adding, renaming, recolouring and moving places | New: `add-place.ts`, `rename-place.ts`, `recolour-place.ts`, `move-place.ts`, `place-rules.ts`. `listPlaces` gains `isAnywhere` |
| `place-changes` | Deleting a place, which moves its tasks. May call `places` and `tasks`, never the other way round, like `project-changes` | New area: `delete-place.ts`, `count-place-tasks.ts`, `index.ts` |
| `tasks` | `moveTasksToPlace(product, fromId, toId)`, which changes only `place_id` and `updated_at`, in every state | New export |
| `resets` | `resetSchedule(product)` reads the changes, `changeResetDay(product, accountId, today, day, now)` writes one | New: `schedule.ts` |
| `reset-steps` | Uses the schedule wherever it used `resetDay` | `view.ts`, `settle.ts`, `summary.ts` |
| `resets/first-week.ts` | Uses the schedule | Changed |
| `accounts` | `changeTimeZone(accounts, accountId, timeZone, now)` and `isKnownTimeZone` | `time-zone.ts` |
| `http` | `place-routes.ts` grows, new `settings-routes.ts` | |

Every change to places takes the account's turn (`takeTurn`), the same lock tasks and projects use. So sorting a task to a place and deleting that place can't cross: whichever goes second sees what the first did.

## Requests

All need sign-in and the page's account, like every other route. Another account's place answers 404 `not_found`, like a missing one.

| Request | Body | Answers |
|---|---|---|
| `GET /api/places` | | `[{ id, name, colour, isAnywhere }]` in order. `isAnywhere` is new; older screens ignore it |
| `POST /api/places` | `{ id, name, colour }`, `id` made on the device | 201 the place. Repeat with the same ID: 200 the same place. 400 `name_empty`, `name_too_long`, `colour_unknown`. 409 `name_taken`, `colour_taken`, `too_many`, `id_taken` (an ID of another account's, said no more about) |
| `PATCH /api/places/:id` | `{ name }` | 200 the place. 400 as above. 409 `name_taken`, `anywhere_fixed`. 404 |
| `POST /api/places/:id/colour` | `{ colour }` | 200 `{ place, swappedWith: { id, name, colour } \| null }`. 400 `colour_unknown`. 404 |
| `POST /api/places/:id/position` | `{ position }`, 0-based, clamped to the list | 200 the whole list in its new order. 404 |
| `GET /api/places/:id/tasks` | | 200 `{ count }`, every state. 404 |
| `DELETE /api/places/:id` | | 200 `{ moved }`. 409 `anywhere_fixed`. 404, also for a repeat after a lost answer |
| `GET /api/settings` | | `{ timeZone, today, resetDay }`, see below |
| `PUT /api/settings/time-zone` | `{ timeZone }` | 200 as `GET /api/settings`, with the new `today`. 400 `unknown_time_zone` |
| `PUT /api/settings/reset-day` | `{ day }`, 1 to 7 | 200 as `GET /api/settings` |

`resetDay` is `{ day, change: { day, startsOn, thisWeekEndsOn } | null }`: the day weeks start on now, and a change that hasn't started yet.

Names are trimmed and counted with `countCharacters` from `src/shared/text.ts`, as other limits are. Name and colour rules live in `src/shared/places.ts` so the screen and the server say the same thing. A unique-violation from the database maps to `name_taken` or `colour_taken`, so two devices at once still get a clear answer.

`isKnownTimeZone` refuses anything `Intl.DateTimeFormat` rejects and anything starting with `+` or `-`. Unlike `acceptedTimeZone` at sign-up, it never falls back to UTC, because here the person chose it.

## Rules

### Reset weeks with changes (`src/shared/reset-weeks.ts`)

A schedule is the list of changes, oldest first: `{ startsOn, day, stretchedFrom }`. With none, every week starts on Sunday.

- **`weekStartsOn(date, schedule)`**: if a change has `stretchedFrom ≤ date < startsOn`, the answer is `stretchedFrom`. Otherwise it is `weekStart(date, d)`, where `d` is the day of the last change with `startsOn ≤ date`, or Sunday.
- **`nextWeekStartsOn(date, schedule)`**: the first day after `date` whose `weekStartsOn` is itself. At most 13 days ahead.
- **`earlierWeeks(thisWeek, schedule, count)`**: `weekStartsOn(thisWeek − 1 day)`, repeated. "Resets finished" counts this week and the five before it this way, not by subtracting 35 days.
- **`firstLineDay(signedUpOn, schedule)`**: `nextWeekStartsOn(signedUpOn)`.
- **`planResetDayChange(today, schedule, day)`**: first drop any change with `startsOn > today`, which is one that hasn't started. If `day` is the day in force today, stop: that cancels it. Otherwise add `{ day, startsOn: the first day after today on that weekday, stretchedFrom: weekStartsOn(today) }`. The week is then 1 to 13 days, which the database also checks.

`resetDay = 7` stays only as the starting day. `weekStart(date, day)` stays as the plain rule the above use.

What the week a reset counted for means doesn't change: `week_starts_on` on `resets` is saved once and never moved. So past weeks keep their dates whatever happens next. A change cancelled after its week had started leaves any reset counted in it with the stretched week's date, which is still true for when it was finished.

### Time zone

- Saving only changes `accounts.time_zone`. The next request works out today from it, as it already does.
- `bringBackForAccount` runs with the new today. A Later task it already brought back stays in Unsorted.
- The answer carries the new `today`. The screen then refreshes every list it holds, so nothing shows yesterday's words.

### Places

- A new place gets the next position. The screen offers the first colour, in the order of the table in `screens.md`, that no place has.
- Recolour to a colour another place has: one statement swaps the two.
- Move: take the list in order, move one to the new index, renumber 0 to n−1 in one statement.
- Delete: count, `moveTasksToPlace(from, anywhere)`, delete, renumber. All in one transaction after `takeTurn`.

## Screens

### Settings

Order: Places, Weekly reset, Time zone, Account, Keyboard shortcuts, Sign out.

**Places.** A list, one row for each place:

- a drag handle (⠿, labelled "Drag to reorder" for screen readers, but hidden from Tab because the buttons do the same job),
- the colour as a swatch with its name in words,
- the name,
- "Edit", which opens the row: name box (not for Anywhere), eight colour buttons each with its name and the place that has it, "Move up", "Move down", "Delete" (not for Anywhere), "Done".

Anywhere's open row says "Anywhere can't be renamed or deleted." Below the list: "Add a place", or "8 places is the most". "Add a place" opens the same kind of row with an empty name and the first free colour, and "Save" and "Cancel".

The row keeps buttons in one line on desktop and wraps on a phone. Every button is at least 44 by 44 pixels.

**Dragging, our own code** (`src/web/features/settings/use-drag-order.ts` with the pure part in `src/web/data/drag-order.ts`):

- Pointer Events only, for mouse, finger and pen. `pointerdown` on the handle, `setPointerCapture`, follow `pointermove`, `pointerup` saves the new position with the same request as the buttons.
- The handle has `touch-action: none`, so dragging it never scrolls the page. Anywhere else on the row scrolls as usual, so scrolling never starts a drag.
- While dragging, the row follows the pointer and a line shows where it will land. Escape, `pointercancel`, or letting go more than one row's height outside the list puts it back.
- The landing index is worked out from the pointer's height against the middle of each row: a pure function, tested without a browser.
- A screen-reader message says where it landed: "Calls moved to position 2 of 6".
- No scrolling while dragging. Eight rows fit on the smallest phone test size; task 12 checks it.

**Weekly reset.** "Reset day", a select of the seven weekdays, then "Resets finished" as now. With a change waiting: "This week runs until Sunday 20 December. Weeks start on Mondays from 21 December."

**Time zone.** A select of `Intl.supportedValuesOf("timeZone")`, showing the account's zone and "Today is Tuesday 15 December". When the device's zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) is different: a button "Use this device's zone (Asia/Kolkata)".

### Everywhere else

Nothing new. The place buttons and Ready already come from `GET /api/places`, so they follow after the refresh. After a place change the screen refreshes `places`, `ready`, every task list and `unsorted`, because names and colours show on all of them.

The task page uses the sort card's words when its place is gone: "That place is no longer there. Choose another".

## Words

| When | Words |
|---|---|
| Name empty | Give the place a name. |
| Name too long | Use 20 characters or fewer. |
| Name taken | You already have a place called (name). |
| Anywhere | Anywhere can't be renamed or deleted. |
| Swap | (Other) is now (old colour). |
| Colour taken while adding | Another place has just taken that colour. Choose another. |
| Delete, asking | Delete (name)? Its (n) tasks will move to Anywhere. / Delete (name)? It has no tasks. Buttons: "Delete", "Keep it" |
| Deleted | (Name) deleted. (n) tasks moved to Anywhere. / (Name) deleted. |
| Gone | That place has been deleted on another device. |
| At most | 8 places is the most. |
| Zone | Today is (weekday day month). |
| Reset day waiting | This week runs until (weekday day month). Weeks start on (weekday)s from (day month). |
| Not saved | Not saved. Try again. (with "Try again", as elsewhere) |

## Tests and the calendar

Rule tests fix the date. Reset week tests use December 2026 to January 2027: Tuesday 15 December 2026, a year end, and every weekday changed to every other weekday, on every weekday of the week. A property test (fast-check) checks that, for any list of changes made by `planResetDayChange`, every day belongs to exactly one week, weeks never overlap or leave gaps, and every week is 1 to 13 days.
