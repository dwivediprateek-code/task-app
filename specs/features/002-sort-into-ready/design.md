# 002 Sort into Ready: design

The parts every task in the [plan](plan.md) shares. Read it before the first task. It builds on the [design of 001](../001-catch-thoughts/design.md).

## Database

`migrations/0003_sort_and_ready.sql`. This exact SQL was run on 2026-12-13 against PostgreSQL 18.7, then undone. `brokenPrivacyRules` found nothing, filing at another account's place failed, and removing an account with filed tasks worked.

```sql
-- Filing a loose end at a place, ticking it off, and undoing either (R-005, R-006).
-- Only adds columns and rules. Every thought already saved stays as it is.
alter table tasks
  add column place_id uuid,
  add column ready_since timestamptz,
  add column done_at timestamptz,
  add column last_change_id uuid,
  add column words_before_sort text,
  add column note_before_sort text,
  add foreign key (account_id, place_id) references places (account_id, id),
  add constraint unsorted_is_bare check
    (state <> 'unsorted' or (place_id is null and ready_since is null and done_at is null)),
  add constraint ready_has_place check
    (state <> 'ready' or (place_id is not null and ready_since is not null and done_at is null)),
  add constraint done_has_moment check (state <> 'done' or done_at is not null),
  add constraint before_sort_is_whole check
    ((words_before_sort is null) = (note_before_sort is null));
create index on tasks (account_id, place_id);

-- Only what a change of state touches. The ID, account and caught moment can never be rewritten.
grant update (words, note, state, place_id, ready_since, done_at, last_change_id,
  words_before_sort, note_before_sort, updated_at) on tasks to taskapp_product;

-- Undo
revoke update on tasks from taskapp_product;
delete from tasks where state <> 'unsorted';
alter table tasks
  drop column place_id, drop column ready_since, drop column done_at, drop column last_change_id,
  drop column words_before_sort, drop column note_before_sort,
  drop constraint if exists unsorted_is_bare, drop constraint if exists ready_has_place,
  drop constraint if exists done_has_moment, drop constraint if exists before_sort_is_whole;
```

## A change of state

Each one carries a **change ID**, a UUIDv7 made on the device. The task remembers the last one in `last_change_id`. That one column answers "is this a repeat?" and "has anything else happened since?".

Every change locks the row first (`select … for update` inside `withAccount`), then:

| Change | Goes ahead when | Does | Otherwise |
|---|---|---|---|
| Sort | state is `unsorted`, **or** state is `ready` and `last_change_id` is this change ID | Copies words and note to the `_before_sort` columns, sets words, note, place, `ready`, `ready_since` | 409 `already_sorted` |
| Undo a sort | state is `ready` and `last_change_id` is the sort's ID | Puts both `_before_sort` values back and clears everything else | 409 `changed` |
| Done | state is `ready` | `done`, `done_at`. Clears the `_before_sort` columns. Keeps place and `ready_since` | 409 `changed` |
| Undo done | state is `done` and `last_change_id` is the tick's ID | `ready` again, clears `done_at`. `ready_since` is untouched, so it returns to its old position | 409 `changed` |

- Every change also sets `last_change_id` to its own ID, and `updated_at`.
- **A repeat** has a change ID equal to `last_change_id`. For the last three it changes nothing and answers 200.
- **A repeated sort applies what it was sent,** starting from the `_before_sort` values and keeping the first `ready_since`. Otherwise, someone whose first try was saved without an answer, and who then chose another place, would silently lose that choice.
- `created_at` never changes, so an undone loose end returns to its old position.
- **Later features:** anything that changes a task must set a new `last_change_id` and clear the `_before_sort` columns. Put that in one helper, `recordChange(changeId, now)`, in `features/tasks/change.ts`.

## Shared rules

| File in `src/shared` | Holds |
|---|---|
| `sort-card.ts` | `oneLine(text)`: line breaks and the spaces around them become one space, then trim. `checkCard({ words, placeId })`: `{ words?: "missing" or "too_long", placeId?: "missing" }`, plus how many characters to remove. `keepOriginal({ original, words, note })`: the note unchanged if the words are the same, otherwise the original words, a blank line, then the note if there is one. Or `too_long` past 10,000 |
| `ready.ts` | `compareReady(a, b)`: by `readySince`, then ID. `groupByPlace(places, tasks)`: places in their own order, without empty ones |

The server and the screen both use `checkCard`. Only the server runs `keepOriginal`, because the screen doesn't have the note.

## Requests

All are guarded, like the other routes marked * in 001. A malformed or unknown task ID, or another account's, gives 404 `not_found`.

| Route | Sends | Answers |
|---|---|---|
| `GET /api/places` | | 200 `[{ id, name, colour }]`, in the person's order |
| `GET /api/tasks?state=ready` | | 200 `[{ id, words, placeId, readySince }]`, in `compareReady` order |
| `POST /api/tasks/:id/sort` | changeId, words, placeId | 200 ready task. 409 `already_sorted`. 404 `place_not_found`, the same for a missing place and another account's. 422 `invalid` with fields `words`, `placeId`, or `note: "too_long"` |
| `POST /api/tasks/:id/undo-card` | changeId, undoes | 200 loose end. 409 `changed` |
| `POST /api/tasks/:id/done` | changeId | 200 `{ id }`. 409 `changed` |
| `POST /api/tasks/:id/undo-done` | changeId, undoes | 200 ready task. 409 `changed` |

`changeId` and `undoes` must be UUIDv7, otherwise 422. The undo route was named `undo-sort` in 002; 003 renamed it `undo-card` when the three quick actions began sharing it. Look the place up inside the same transaction, before updating. Places come from `features/places/index.ts` (`listPlaces`, `hasPlace`), never from the tasks area reading that table.

## Browser: what is kept where

| File in `src/web` | Job |
|---|---|
| `data/places.ts`, additions to `data/tasks.ts` | Requests and Zod shapes |
| `data/use-unsorted.ts`, `data/use-note.ts` | Moved out of `features/tasks/`, because Ready and Sort need them too |
| `data/sort-session.ts` | The card in progress, skipped IDs and the last filed card. No DOM, with requests, clock and ID maker passed in, like `unsaved-thoughts.ts` |
| `data/sorting.ts` | The one sort session for this tab, joined to the lists, like `unsaved.ts` |
| `data/tick-list.ts`, `data/ticking.ts` | The same pair for ticked tasks and their 5 seconds |
| `features/sorting/` | The Sort screen |
| `features/ready/` | The Ready screen |
| `ui/use-media.ts`, `ui/is-typing.ts`, `ui/ask-dialog.tsx`, `ui/visible-height.ts`, `ui/note.tsx` | Screen width, "is someone typing", the two-button question, the space above a phone keyboard, and a note that opens |

**Why outside the screens:** when a session ends, sign-in replaces the screen. A card kept inside the screen would be lost (AC-002.6).

- **Who it belongs to:** `AppLayout` calls `resumeFor(account.id)` on both, as it does for unsent thoughts. Another account empties them. So do signing out and "Continue".
- **Closing:** when the address is no longer `/sort`, `App` calls `sorting.close()`, which drops the card, the skipped IDs and the undo. Don't do this when the screen unmounts, because an ended session also unmounts it.
- **Query keys:** `["tasks", "ready", accountId]` and `["places", accountId]`, with the settings `useUnsorted` has. One function, `forgetAccountLists()`, removes everything on sign-out and "Continue".
- **After a save,** cancel list requests in progress before editing a cached list, as `unsaved.ts` does. Otherwise an older answer brings a filed or ticked task back.

## Browser: sorting

- **Order:** the Unsorted list reversed, without skipped ones, ones filed in this sitting, and unsent ones.
- **A card is fixed once open.** Fresh lists change only the "4 more after this" number.
- **File it** checks the card, then waits for the server with the button showing "Saving". Presses while saving do nothing. Neither does one on an untouched card in its first 500 ms, which is the second half of a double press.
- **The change ID** is made on the first press for a card and kept for every retry, even if the card is edited in between. Undo does the same with its own.
- **What each answer does:** `already_sorted` or `not_found` says so and moves on. `place_not_found` reloads places, clears the choice and asks again. Anything else keeps the card with "Try again".
- **Changed** means the first step or place differs from a fresh card. A card reopened by Undo counts as changed.
- **The ending** stays until sorting is opened again, even if thoughts arrive. If there are some, it offers "Sort 2 more". If the stored list is empty while a fresh one is loading, wait for it before showing the ending.
- **Asking before leaving:** `useBlocker` from React Router, which needs `createBrowserRouter`. Tested here on all four browsers, with Back and with links: keep the `<Routes>` in `app.tsx` and serve them from one `{ path: "*", element: <App /> }`. Skip and Undo open the same question themselves. Closing the page uses `beforeunload`.
- **Desktop or phone:** `matchMedia("(hover: hover) and (pointer: fine)")`, as in `tasks.css`. Tested: true on both desktop test browsers, false on both phones. If true, focus and select the first step when a card opens. If not, focus the heading.
- **Selecting on a tap:** on focus, if the text is still the original, call `setSelectionRange` inside `requestAnimationFrame`. Tested on all four.
- **Enter in the first step** moves to the places. Ignore it while `isComposing`, when `keyCode` is 229, or when `event.repeat`. In the places, Enter files the card, which browsers do by themselves.
- **Places** are radio buttons in a `fieldset`. The real `input` covers the whole coloured label with `opacity: 0`, so it's 44 pixels and arrow keys work. The chosen one gets an outline and a tick mark. Map `colour` to the tokens in `ui/tokens.css`.
- **On a phone,** the card fills the screen: heading with "Stop", a part that scrolls, then "Skip" and "File it". Its height and top follow `window.visualViewport`, because an iPhone keyboard covers the page without resizing it. Under 720 pixels, hide the header with CSS and keep `AppLayout` mounted, so unsent thoughts still send.

## Browser: Ready

- **720 pixels** (`use-media.ts`) chooses columns or bands. The order in the page is the same.
- **Columns:** at least 12rem wide, so five fit at 1280. This screen uses the full width, not the 44rem other screens have. The box that scrolls sideways can take keyboard focus and has a label. The page itself never scrolls sideways.
- **Bands:** each heading holds a button with `aria-expanded`. Pressing the open one does nothing (`aria-disabled`). The choice is kept in `localStorage` under `taskapp-open-place` as `{ accountId: placeId }`, read and written inside `try`. If that place is hidden, show the first one without forgetting the choice.
- **Ticked tasks stay in their position** because the tick list keeps its own copy of the task. The screen shows the server's list joined with it, sorted by `compareReady`. Counts leave ticked ones out.
- **Timing:** 5 seconds from the tick. It pauses while "Undo" has focus or the pointer. If the save takes longer, the task stays until there's an answer. Unticking the box is the same as "Undo", and an undo pressed during a save waits for it.
- **When a tick fails,** untick it and show "Not saved" with "Try again". If a later list no longer has the task, the save had worked, so drop it. When an undo fails, it stays struck through with the same words.
- **Leaving Ready** drops finished ticks. One still saving carries on, and a failed one still shows on return.
- **Focus:** if it's inside a task that goes, move it to the next task in that place, then the previous one, then the Ready heading.
- **2,000 tasks:** `content-visibility: auto` on each row. No virtual list, which breaks finding text on the page.
- **Announcements:** one polite live region on each screen, for "Filed in Calls", "Done", "Undone" and each new card. Problems use `role="alert"`.
