# 003 Other lists: design

The parts every task in the [plan](plan.md) shares. Read it before the first task. It builds on the [design of 002](../002-sort-into-ready/design.md).

## Database

`migrations/0004_other_lists.sql`. Run this exact SQL against PostgreSQL 18.7 and undo it before the migration task is committed.

```sql
-- Handing a task over, keeping it, finishing it and putting it in Trash (R-005, R-008).
-- Only adds columns, rules and indexes. Every task already saved stays as it is.
alter table tasks
  add column with_whom text,
  add column handed_over_on date,
  add column state_before_trash text,
  add column trashed_at timestamptz,
  add constraint with_whom_is_whole check
    ((with_whom is null) = (handed_over_on is null)),
  add constraint with_whom_fits check
    (with_whom is null or char_length(with_whom) between 1 and 60),
  add constraint with_others_is_whole check
    (state <> 'with_others' or (with_whom is not null and place_id is null
      and ready_since is null and done_at is null and trashed_at is null)),
  add constraint with_whom_only_where_allowed check
    (with_whom is null or state in ('with_others', 'done', 'trashed')),
  add constraint trash_is_whole check
    ((state = 'trashed') = (trashed_at is not null and state_before_trash is not null)),
  add constraint state_before_trash_is_real check
    (state_before_trash is null or state_before_trash in
      ('unsorted', 'ready', 'with_others', 'later', 'done'));
create index on tasks (account_id, handed_over_on, created_at) where state = 'with_others';
create index on tasks (account_id, done_at desc) where state = 'done';
create index on tasks (account_id, trashed_at desc) where state = 'trashed';

-- Only the new fields. Trash may delete a person's own rows; the database still does the filtering.
grant update (with_whom, handed_over_on, state_before_trash, trashed_at) on tasks to taskapp_product;
grant delete on tasks to taskapp_product;

-- Undo
revoke delete on tasks from taskapp_product;
revoke update (with_whom, handed_over_on, state_before_trash, trashed_at) on tasks from taskapp_product;
alter table tasks
  drop column with_whom, drop column handed_over_on,
  drop column state_before_trash, drop column trashed_at,
  drop constraint if exists with_whom_is_whole,
  drop constraint if exists with_whom_fits,
  drop constraint if exists with_others_is_whole,
  drop constraint if exists with_whom_only_where_allowed,
  drop constraint if exists trash_is_whole,
  drop constraint if exists state_before_trash_is_real;
```

- **Done keeps everything** needed to reopen or restore it: place, name and handed-over day. It clears `ready_since`.
- **Trash keeps everything** and adds `state_before_trash` and `trashed_at`. It is the only state where either is set.
- **With others** has a name and a day, and never a place. `handed_over_on` is a plain day in the account's time zone.
- **Later** may keep a place, but never a name.
- Existing constraints from 0003 still hold. Every write path clears fields a state can't have.

## A change of state

Every move carries a change ID made on the device. The row is locked, then read, as in 002.

| Move | Goes ahead when | Does |
|---|---|---|
| `later` | any state except `trashed` | Keeps words, note and place; drops name and day; clears `ready_since`, `done_at` and trash fields |
| `done` | any state except `trashed` | `done`, `done_at` now; keeps words, note, place, name and day; clears `ready_since` |
| `with_others` | any state except `trashed` | Needs a name; `with_others`, name and today's day; clears place, `ready_since` and `done_at` |
| `ready` | any state except `trashed` | Needs a place; `ready`, `ready_since` now; drops name and day; clears `done_at` |
| `trashed` | any state except `trashed` | `trashed`, remembers the state it came from and the moment; keeps everything else |
| restore | `trashed`, within 30 days | Back to the remembered state. A missing place becomes Anywhere and the answer says `placeReplaced: true` |

- Every move sets `last_change_id` and `updated_at`. A repeat with the same change ID changes nothing and answers 200 with the current task.
- **From Unsorted,** a move to Later, Done or Trash is a card action: it copies the original words and note to `words_before_sort`/`note_before_sort` first. A changed first step still puts the original words at the start of the note. This makes one Undo work for File it and the three quick actions.
- From any other state, a move clears the before-sort copy: there is no card undo for a detail-screen move.
- **Move to Ready from Unsorted** applies the card rules in `sortTask` (words, place, note), so opening a loose end and choosing Ready behaves like File it.
- **Move from Trash** is only restore. A delete is `trashed`; restoring is its own route.
- A missing place, another account's place and a deleted place all answer 404 `place_not_found`.
- An empty or too-long name answers 422 with `withWhom: "missing"` or `"too_long"`.

## Requests

All are guarded. An unknown, malformed or another account's task is 404 `not_found`.

| Route | Sends | Answers |
|---|---|---|
| `GET /api/tasks?state=with_others\|later\|done\|trashed` | | 200 list items |
| `GET /api/tasks/counts` | | 200 `{ unsorted, withOthers, later, done, trashed }` |
| `GET /api/tasks/:id` | | 200 task details |
| `POST /api/tasks/:id/move` | changeId, to, words?, placeId?, withWhom? | 200 task. 404 `place_not_found`. 409 `wrong_state`. 422 fields |
| `POST /api/tasks/:id/restore` | changeId, undoes | 200 task with `placeReplaced`. 404 `not_found` after 30 days, or `place_not_found` if Anywhere is missing. 409 `changed` if another change arrived since the trash |
| `POST /api/tasks/:id/undo-card` | changeId, undoes | 200 loose end. 409 `changed` |
| `PATCH /api/tasks/:id` | changeId, words?, note?, placeId? | 200 task details. 422 fields. 404 `place_not_found` |
| `POST /api/tasks/:id/sort` (extended) | changeId, words, placeId?, withWhom? | 200 ready or With others task |

- `sort` now accepts exactly one of `placeId` or `withWhom`. A name files it With others and ignores a place; a place files it Ready.
- `undo-card` replaces `undo-sort`; the 002 screen and tests move to it. It restores any card action from `ready`, `later`, `done` or `trashed` when the before-sort copy exists and `last_change_id` is the action.
- `PATCH` sends only the fields someone changed. It locks, applies those fields, sets a new `last_change_id`, clears the before-sort copy, and returns the task. A repeat with the same change ID changes nothing. Different fields from two devices both survive; the last save wins for the same field.
- List items are `{ id, lastChangeId, words, placeId, withWhom, handedOverOn, doneAt, trashedAt, daysLeft }`, with nulls where they don't apply. Restore sends the `lastChangeId` it saw as `undoes`, so another device's change is refused.
- Task details add `state` and the same fields to the 002 shape.

## Lists and times

- **With others:** `handed_over_on` oldest first, then `created_at`, then ID.
- **Later:** newest caught first (`created_at desc`, then ID).
- **Done:** the 90 days ending today in the account's time zone, by `done_at` newest first. Older tasks stay in the table.
- **Trash:** `trashed_at` within 30 days, newest first. `daysLeft` is 30 minus the whole days since `trashed_at`, never below 0. Restoring after 30 exact days answers not found.
- **Counts** use the same cut-offs as the lists, so a count never promises something the list hides.
- **Purge:** at server start and every 24 hours, list the accounts with the accounts connection, then for each one use `withAccount` to delete its trashed tasks older than 30 days in batches of 500. A failure is retried on the next pass and never stops the server.
- A shared `day.ts` turns a moment into `YYYY-MM-DD` in a time zone, adds days and compares days. It takes the moment as an input and never reads the clock.

## Browser

| File in `src/web` | Job |
|---|---|
| `data/tasks.ts` | List, counts, detail, move, restore, edit requests and Zod shapes |
| `data/use-task-list.ts`, `data/use-counts.ts`, `data/use-task.ts` | Queries with `["tasks", state, accountId]`, `["tasks", "counts", accountId]`, `["task", accountId, id]`, 60-second refresh |
| `data/changes.ts` | One move/edit request at a time per task, with the change ID kept for a retry and cached lists repaired after a save |
| `features/more/` | More, with counts |
| `features/lists/` | With others, Later, Done, Trash and their row actions |
| `features/task/` | Task page, desktop panel, state picker, note links |
| `features/sorting/` | Me/Someone else, a name, "More actions" and Undo for all four |
| `ui/place-buttons.tsx`, `ui/place-picker.tsx`, `ui/note-text.tsx` | Place buttons shared with sorting, the place question, and safe note text |

- **More** is a page at `/more`. The menu holds Ready, Unsorted with its count, More and Settings.
- **Lists** are `/with-others`, `/later`, `/done`, `/trash`. Each row links to `/tasks/:id`.
- **A task** at `/tasks/:id` is a full page under 720 pixels and a panel beside the list at 720 or more. The panel's left side is the list for the task's current state; closing returns there. A direct address works the same. Focus returns to the task's row after closing.
- **Asking for a place** uses the same coloured buttons as the card and the same "Choose a place" message. Cancelling changes nothing.
- **Row actions** keep the row in place, show "Saving", then "Not saved" with "Try again" if they fail. A list action that another device got to first says so and reloads the list.
- **Quick actions** sit behind one "More actions" disclosure on the card. File it and Skip stay visible. Undo is one button for all four card actions.
- **Notes** are rendered as plain text. Only `http://` and `https://` runs become links, opened with `rel="noopener noreferrer"` in a new tab.
- **Keyboard:** G then L opens Later and joins the shortcut list. Tab and Enter work on every row action. `?` lists the new shortcut.
- **Keeping up:** lists use the 002 query settings. After a move or edit, cancel a list request in progress before editing cached lists, so an older answer can't bring a task back.

## Out of scope until later

- Projects, dates and search: their columns stay null and their buttons are absent, not dead.
- Changing places: the place-gone restore path is tested with a made-up task having no place.
