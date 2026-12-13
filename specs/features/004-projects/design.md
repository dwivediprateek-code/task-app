# 004 Projects: design

The parts every task in the [plan](plan.md) shares. Read it before the first task. It builds on the [design of 003](../003-other-lists/design.md).

## Database

`migrations/0005_projects.sql`. This exact SQL, and its Undo, was run against PostgreSQL 18.7 on 2026-12-13, over a database that already held a task. The account rules, each constraint and the lock below were tried too.

```sql
-- Projects, and which one a task belongs to (R-007).
-- Only adds a table, columns, rules and indexes. Every task already saved stays as it is, in no project.
create table projects (
  id uuid primary key,
  account_id uuid not null references accounts on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  done_when text not null default '' check (char_length(done_when) <= 300),
  state text not null check (state in ('active', 'later', 'finished', 'trashed')),
  state_before_trash text check (state_before_trash in ('active', 'later', 'finished')),
  finished_at timestamptz,
  trashed_at timestamptz,
  last_change_id uuid not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (account_id, id),
  constraint project_trash_is_whole check
    ((state = 'trashed') = (trashed_at is not null and state_before_trash is not null)),
  constraint project_trash_is_paired check
    ((trashed_at is null) = (state_before_trash is null)),
  constraint project_finished_has_moment check
    ((state = 'finished' or state_before_trash is not distinct from 'finished')
      = (finished_at is not null))
);
create index projects_by_state on projects (account_id, state);

alter table projects enable row level security;
create policy own_account on projects to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
grant select, insert, delete on projects to taskapp_product;
grant update (name, done_when, state, state_before_trash, finished_at, trashed_at,
  last_change_id, updated_at) on projects to taskapp_product;

alter table tasks
  add column project_id uuid,
  add column trashed_with_project boolean not null default false,
  add constraint tasks_project_same_account foreign key (account_id, project_id)
    references projects (account_id, id) on delete set null (project_id),
  add constraint unsorted_has_no_project check (state <> 'unsorted' or project_id is null),
  add constraint trashed_with_project_is_trashed check
    (not trashed_with_project or state = 'trashed');
create index tasks_by_project on tasks (account_id, project_id) where project_id is not null;
grant update (project_id, trashed_with_project) on tasks to taskapp_product;

-- Undo
revoke update (project_id, trashed_with_project) on tasks from taskapp_product;
alter table tasks drop column project_id, drop column trashed_with_project;
drop table projects;
```

- **`trashed_with_project`** marks tasks deleted with their project, so restoring the project brings back those and no others.
- **Deleting a project row only clears `project_id`** on tasks that still point at it. No task is lost.
- The unused "last looked at" column arrives with 006.
- A finished project holding no unfinished tasks can't be a simple database rule, so the code keeps it, under the lock below.

## Taking turns

Finishing a project while another device adds a step to it must not leave a Ready task in a finished project. Locking the project and its tasks row by row could deadlock, because some changes start from a task and others from a project. So **every change to a task or project first takes one lock for the account**:

```sql
select pg_advisory_xact_lock(hashtextextended(current_account()::text, 4))
```

`takeTurn(product)` in `src/server/db/take-turn.ts` runs it. Call it as the first statement of every `withAccount` that changes an existing task or any project, including `lockTask` (so all of 002 and 003 get it) and each purge batch. Catching a thought and all reading don't need it. It ends with the transaction, and never makes another account wait.

## Server areas

Areas may not import each other in a circle, and the commit hook checks it. So the direction is fixed:

| Area | Owns | May call |
|---|---|---|
| `features/projects` | The `projects` table: read, create, rename, change its own state | `db`, `shared` |
| `features/tasks` | The `tasks` table, including `project-tasks.ts`: count, finish, release, trash and restore a project's tasks | `places`, `projects` |
| `features/project-changes` | Nothing. Requests that touch both, in one transaction | `projects`, `tasks` |

`projects/index.ts` gives `tasks` these: `projectsById(product)` (id to name and state, one query), `projectsIn(product, state)`, `createProject`, `findProject`.

## Rules

Pure functions in `src/shared/projects.ts`, tested beside it:

- `isStuck({ state, ready, withOthers, comingBack })`: active, and all three counts are 0. `comingBack` is always 0 until 005.
- `projectLine(project)`: "Stuck: no next step", "2 ready", or "1 with others" when none are ready.
- `compareProjects`: stuck first, then by name ignoring case, then by ID.
- `checkProject({ name, doneWhen })`: name 1 to 120 after trimming and `oneLine`, "Done when" up to 300, both counted with `countCharacters`.
- `suggestedName(words)`: the first 120 characters of the original words, by code point.

**A task and its project,** whenever a task changes state or is restored. `settleProject` in `tasks/settle-project.ts` is the only place that decides it:

| Its project is | Task becomes Ready, With others or Later | Task becomes Done |
|---|---|---|
| active | stays | stays |
| later | stays, and the answer has `hiddenIn: name` | stays |
| finished | leaves it, and the answer has `leftProject: name` | stays |
| trashed | leaves it, and the answer has `leftProject: name` | leaves it, and the answer has `leftProject: name` |

`moveTask`, `restoreTask` and `undoFinish` use it. `hiddenIn` and `leftProject` are null otherwise, and a repeat may answer null for `leftProject`, as `placeReplaced` does in 003.

**Hidden tasks:** Ready, With others, Later and their counts leave out tasks whose project is in Later. Done and Trash don't.

## Project changes

All take the account lock and carry a change ID. A repeat of the last change answers 200 with the project as it is.

| Move | From | Asks when | Does |
|---|---|---|---|
| `finished` | active | any task is Ready, With others or Later | `finish`: those become Done now, keeping place, name and day. `keep`: those leave the project. Sets `finished_at` |
| `later` | active | never | Changes only the project. Tasks aren't touched, so they come back exactly as they were |
| `active` | later, finished | never | Clears `finished_at` |
| `trashed` | active, later, finished | any task isn't in Trash | `delete`: those go to Trash, remember their state, and get `trashed_with_project`. `keep`: those leave the project |
| restore | trashed, within 30 days | never | Back to the remembered state. Tasks with the flag return to their remembered state and lose the flag. A Ready one whose place is gone goes to Anywhere, and the answer has `placesReplaced: n` |

- Tasks changed in bulk get the project's change ID, `updated_at`, and no before-sort copy. One `update` statement each, never a loop.
- Tasks already in Trash keep their link. What happens to it is decided when they're restored.
- **Asking:** if a choice is needed and `tasks` wasn't sent, the answer is 409 `choose` with the counts, and nothing changes. So the question is always right, even if another device just added a step.
- **Purge:** in each account, trashed tasks first, then trashed projects, with the same 30-day cut-off and batches of 500.

## Requests

All are guarded. Unknown, malformed or another account's project is 404 `not_found`. Add every new route to `tests/server/every-route.test.ts` with a try from a second account.

| Route | Sends | Answers |
|---|---|---|
| `GET /api/projects` | | 200 active projects: `{ id, name, ready, withOthers, lastChangeId }`. Two queries at most, whatever the number |
| `POST /api/projects` | id, changeId, name, doneWhen? | 201, or 200 if repeated. 422 fields |
| `GET /api/projects/:id` | | 200 `{ id, name, doneWhen, state, lastChangeId, tasks }`, without tasks in Trash |
| `PATCH /api/projects/:id` | changeId, name?, doneWhen? | 200 project. Only changed fields. 422 fields |
| `POST /api/projects/:id/move` | changeId, from, to, tasks? | 200 project. 409 `choose` with `counts: { tasks, done }`. 409 `changed` if it isn't in `from` |
| `POST /api/projects/:id/restore` | changeId | 200 `{ project, placesReplaced }`. 404 after 30 days. 409 `changed` if it isn't in Trash |
| `POST /api/projects/:id/steps` | id, changeId, words, placeId | 201 Ready task, or 200 if repeated. 404 `place_not_found`. 409 `project_not_active`. 422 fields |
| `POST /api/tasks/:id/sort`, and `/move` from a card | also `project?: { id, name? }` | `name` means "create this one". 404 `project_not_found`, 409 `project_not_active`, 422 `projectName` |
| `PATCH /api/tasks/:id` | also `projectId?` (or null) | Same project errors. 422 `projectId: "not_allowed"` for a loose end or a task in Trash |

- Every task answer gains `projectId` and `projectName`, both nullable.
- List items gain `kind: "task" | "project"`, `projectName` and `trashedWithProject`. A project's `words` is its name. Later puts them by `created_at`, Done by `done_at` or `finished_at`, and Trash by `trashed_at`, newest first, a project before its own tasks. Counts use the same rows.
- `/move` ignores `project` for "Delete", and for tasks that aren't loose ends.
- `request.ts` passes `counts` through on a failed answer, as it does `fields`.

## A project made by a card

- The device makes the new project's ID once per card and keeps it for every retry.
- The server creates it in the same transaction as the task's change, with the card's change ID as its `last_change_id`.
- If a project with that ID already exists in the account, the task joins it. It takes the new name only if its `last_change_id` is this card's.
- A retry of `sort` that now has another project, or none, also removes the one it made before, by the undo rule below.
- **Undo** removes the project only if its `last_change_id` is the card's change ID, and no other task, in any state, points at it. Joining a project never changes its `last_change_id`.
- After Undo the card opens with the same project. If the new one was removed it is "new" again with the same name. If it was kept, the undo answer has `projectKept: true` and the card shows it as an existing one.

## Browser

| File in `src/web` | Job |
|---|---|
| `data/refresh.ts` | `refreshAfterChange(client, accountId)`: cancels, then refreshes `tasks`, `task`, `projects` and `project`. Used by every change, also ticking and sorting |
| `data/projects.ts`, `data/use-projects.ts`, `data/use-project.ts` | Requests, Zod shapes and queries: `["projects", accountId]`, `["project", accountId, id]`, refreshed every 60 seconds |
| `data/project-changes.ts` | As `changes.ts`: one at a time, change ID kept for a retry. The key includes the target and the choice |
| `data/whats-next.ts` | Which stuck projects to ask about |
| `data/step-drafts.ts` | Words and place of an unfinished step, per project, in memory |
| `features/projects/` | List, page, add and edit, finish and delete questions |
| `ui/tick-row.tsx` | The Ready row, moved out of `ready.tsx`, with its actions passed in |
| `ui/step-form.tsx`, `ui/choice-dialog.tsx` | A box with places, and a question with up to three answers |

- **Addresses:** `/projects` and `/projects/:id`. From 720 pixels the list is on the left. `/projects` alone says "Choose a project" on the right.
- **Menu:** Ready, Unsorted, Projects, More. Settings is the last link on More, without a count.
- **Sort card:** a native `<select>` named "Project": None, the active projects, "New project…". The last one shows a "Project name" field, filled with `suggestedName`. It sits after the places, for both Me and Someone else. Choosing any project counts as a change to the card.
- **Project page:** tasks in the order the spec says, then "Done (n)" as a `<details>`. `ticking` is shared with Ready, so call `ticking.leave()` when the page closes, and merge ticked tasks into the list as Ready does.
- **Opening a task from a project** passes `state: { from: "/projects/:id" }`. Close goes back there with `focusTask`, and the desktop panel lists that project's tasks.
- **Messages:** "It left (project), which is finished." "It left (project), which is in Trash." "It's in (project), which is in Later, so it's hidden until you make that active."

### What's next?

1. `tick-list.ts` gets `onSettled(task)`, called only when the 5 seconds run out. Not after Undo, leaving, or a failed save.
2. While Ready is open, `whats-next.ts` then loads the project list afresh. If the project is stuck, and no other ticked task of it still has its Undo, it joins the queue once. If loading fails it doesn't ask.
3. The first in the queue shows. It goes after a step is added, "Project finished", "Not now", or when the project list says it's moving again. Leaving Ready empties the queue.
4. It's the last thing in the Ready section, with `position: sticky` at the bottom, at most 60% of the visible height, scrolling inside. Because it can slide over a task, it ignores presses for its first 500 ms.
5. It waits while `isTyping(document.activeElement)` is true, or a dialog is open. It never takes focus, and is announced through Ready's existing `role="status"` line.
6. The page has `scroll-padding-bottom` while it shows, so keyboard focus is never hidden under it.
