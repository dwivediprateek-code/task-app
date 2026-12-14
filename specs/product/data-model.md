# Data model

```mermaid
erDiagram
ACCOUNT ||--o{ PLACE : has
ACCOUNT ||--o{ PROJECT : has
ACCOUNT ||--o{ TASK : has
ACCOUNT ||--o{ RESET : has
ACCOUNT ||--o{ SESSION : has
PROJECT |o--o{ TASK : groups
PLACE |o--o{ TASK : "done at"
RESET ||--o{ RESET_ANSWER : records
```

| Entity | Fields besides ID, account, created and updated |
|---|---|
| Account | email, email in lower case (unique), password hash, time zone, reset day, reset line dismissed on, first sorted on |
| Place | name, colour, position, is Anywhere |
| Project | name, done when, state, state before trash, trashed at, finished at, last looked at, last change |
| Task | words, note, state, place, project, with whom, handed over on, due on, bring back on, ready since, done at, state before trash, trashed at, whether it was deleted with its project, last looked at, last change, words and note before sorting |
| Reset | started at, current step, result of each step (clear or skipped), finished at, counted or not, first day of its reset week, the items chosen for steps 4 and 5 |
| Reset answer | step, item, answer, at |
| Session | token hash, last used at, expires at |

## Rules

- IDs are UUIDv7. Tasks get theirs on the device. A repeat with the same ID and account returns the first result. An ID that belongs to another account is refused without saying why.
- Each change of a task's state carries an ID made on the device. A repeat isn't done twice, and undo works only if that change is still the latest (D-064).
- The words and note from before sorting are kept only until the task next changes, so undo can restore them exactly.
- Links between records must stay within one account, enforced by the database.
- Moments are stored in UTC. Due, bring back and handed over are plain dates.
- Stuck is worked out when shown, never stored.

## Task states

| State | Needs | Can't have |
|---|---|---|
| unsorted | words | place, project, with whom, dates |
| ready | place | with whom |
| with others | with whom, handed over on | place, bring back on |
| later | words | with whom |
| done | done at | |
| trashed | state before trash, trashed at | |

Any state can move to any other, except that nothing returns to unsorted by hand. Only three things do that: "bring back on" for a Later task, undoing a sort, and restoring a loose end from Trash. Moving to a state drops fields it can't have, except that trash and done keep everything, so they can be restored. A Later task that comes back to unsorted loses its place, project and dates, and the note gains a first line naming the due date and project it had, if there's room (D-075). Undoing a sort adds no such line.
