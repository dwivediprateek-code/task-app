# Data model

```mermaid
erDiagram
ACCOUNT ||--o{ PLACE : has
ACCOUNT ||--o{ PROJECT : has
ACCOUNT ||--o{ TASK : has
ACCOUNT ||--o{ RESET : has
ACCOUNT ||--o{ SESSION : has
ACCOUNT ||--o| PASSWORD_LINK : has
PROJECT |o--o{ TASK : groups
PLACE |o--o{ TASK : "done at"
RESET ||--o{ RESET_ITEM : asks
ACCOUNT ||--o| RESET_SETTINGS : has
```

| Entity | Fields besides ID, account, created and updated |
|---|---|
| Account | email, email in lower case (unique), password hash, time zone, reset day |
| Place | name, colour, position, is Anywhere |
| Project | name, done when, state, state before trash, trashed at, finished at, last looked at, last change |
| Task | words, note, state, place, project, with whom, handed over on, due on, bring back on, ready since, done at, state before trash, trashed at, whether it was deleted with its project, last looked at, last change, words and note before sorting |
| Reset | started at, result of each step (to do, clear, nothing to do or skipped), finished at, first day of the reset week it counted for, if any |
| Reset item | step (4 or 5), position, the task or project, answered at. Only "still waiting" and "keep" are saved here. Any other answer is the change to the task itself |
| Reset settings | first day of the week the first loose end was sorted in, week the reset line was dismissed for |
| Session | token hash, last used at, expires at |
| Password link | hash of its secret, expires at. At most one for each account |
| Failed try | what it was for (sign-in or changing the password), the email in scrambled form or the account, when. Sign-in tries belong to no account, because the email may not have one |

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
