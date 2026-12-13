# 002 Sort into Ready: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests and browser rules are in the [design](design.md). In short:

1. **Each change is all or nothing.** Filing, ticking and undoing are one request each. The database refuses a Ready task without a place.
2. **Each change carries its own ID,** made on the device. Trying again can't do it twice, and undo can tell if another device has changed the task since.
3. **The original is kept until the next change,** so undo puts it back exactly, instead of working it out from the note.
4. **The half-filled card lives outside the screen,** so signing in again doesn't lose it.
5. **Server first, then Ready, then sorting.** Ready can be tested before the card exists.

## Alternatives rejected

- **Comparing the time of the last change** to spot another device. Two changes can share a moment, and a fixed clock in tests would hide the bug.
- **Cutting the original words back out of the note** to undo. Fragile once notes can be edited in 003. Cost of our way: a second copy of the words and note until the task next changes.
- **Moving to the next card before the save is confirmed.** Quicker on a bad connection, but a failure would have to bring an old card back over the one being filled in. Catching stays instant, because it has nothing to fill in.
- **Separate phone and desktop screens.** One set of parts with two layouts is less to keep right.
- **A package for dialogs, columns or long lists.** Not needed. No new packages.

## Data and API changes

Six new columns and four rules on `tasks`, and five new kinds of request plus a new `state=ready` list. The SQL and requests are in the [design](design.md#database). Existing thoughts aren't altered.

**Going back:** older code works with the new columns, but shows no filed or ticked tasks. To remove the columns, run the "Undo" part as the owner role and delete the row for `0003_sort_and_ready.sql` from `kysely_migration`. That deletes every task that isn't in Unsorted, so it's only for the preview and needs the owner's yes.

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [x] 1. **The new columns** (AC-002.12). `migrations/0003_sort_and_ready.sql` exactly as in the design, `src/server/db/tables.ts`. Tests in `tests/server/account-separation.test.ts`: with the product role, filing at another account's place fails, changing another account's task changes nothing, and `account_id` and `created_at` can't be updated. Also that a Ready task without a place is refused, and that deleting an account with filed tasks works.
- [x] 2. **Shared rules** (AC-002.2, AC-002.3, AC-002.7). `src/shared/sort-card.ts`, `ready.ts`, new words in `messages.ts`. fast-check proves `keepOriginal` always starts with the original words, ends with the old note and never passes 10,000.
- [x] 3. **Sort and undo, on the server** (AC-002.1 to AC-002.3, AC-002.5, AC-002.6, AC-002.12). `src/server/features/tasks/change.ts`, `sort-task.ts`, `undo-sort.ts`, `features/places/index.ts`, `http/task-routes.ts`. Tests: `tests/server/sort-routes.test.ts`, with two at the same moment, a repeat, a repeat with another place, and a second account. Add the routes to `tests/server/every-route.test.ts`, and words and notes to `logs.test.ts`.
- [x] 4. **Places and the Ready list** (AC-002.7, AC-002.12). `features/places/list-places.ts`, `features/tasks/list-ready.ts`, `http/place-routes.ts`, `task-routes.ts`. Same two kinds of test.
- [x] 5. **Done and undo, on the server** (AC-002.9, AC-002.12). `features/tasks/finish-task.ts`, `undo-finish.ts`, `task-routes.ts`. Same tests, plus a sort's undo refused after a tick.
- [x] 6. **Make room in the browser,** with no change anyone sees. `createBrowserRouter` in `src/web/app/main.tsx`, `forgetAccountLists()`, `ui/is-typing.ts` moved out of `app/shortcuts.ts`, `ui/use-media.ts`, `ui/ask-dialog.tsx`. Screens of one area can't import another's, so move `use-unsorted.ts` from `features/tasks/` to `data/`, and split `note.tsx` into `data/use-note.ts` (loading) and `ui/note.tsx` (display, told what to show). In `tests/browser/app-test.ts`, `use()` presses Space for checkboxes and radio buttons.
- [ ] 7. **Ready, to look at** (AC-002.7, AC-002.8, AC-002.10, AC-002.11). `src/web/data/places.ts`, `data/tasks.ts`, `features/ready/`, `app/app.tsx`, `app-layout.tsx`. Ready becomes the first screen and joins the menu. Make `signUpByHand` in `tests/browser/setup.ts` wait for Ready, then open Unsorted, so older tests keep their start. Change the tests of 001 that expect Unsorted after signing up or in, and nothing else in them. Tests file tasks through requests, with helpers in `setup.ts`.
- [ ] 8. **The list of ticks** (AC-002.9). `src/web/data/tick-list.ts` and its test beside it, with a fake clock. No screen yet.
- [ ] 9. **Ticking on the screen** (AC-002.9). `data/ticking.ts`, `features/ready/`.
- [ ] 10. **The sort session** (AC-002.1, AC-002.4 to AC-002.6). `src/web/data/sort-session.ts` and its test beside it. No screen yet.
- [ ] 11. **The card** (AC-002.1 to AC-002.3). `data/sorting.ts`, `features/sorting/`, the `/sort` address, "Start sorting" in `features/tasks/unsorted.tsx`, and the sort link on an empty Ready.
- [ ] 12. **Skip, stop, leave and the ending** (AC-002.4).
- [ ] 13. **Undo and trouble** (AC-002.5, AC-002.6). Includes the ended session and the second account. Use the pattern in `tests/browser/settings.spec.ts` and `other-account.spec.ts`.
- [ ] 14. **Shortcuts** (AC-002.13). `src/shared/shortcuts.ts`, `app/shortcuts.ts`, the numbers in `features/sorting/`. `?` lists the new ones.
- [ ] 15. **Above the phone keyboard** (AC-002.1 and the rule on "File it"). `ui/visible-height.ts`. Playwright has no phone keyboard, so test by shrinking the window to 390 by 400.
- [ ] 16. **Everything together** (AC-002.9, AC-002.10). Extend `tests/browser/whole-journey.spec.ts`: catch, sort, tick and undo, by touch, keyboard and mouse, then 2,000 Ready tasks in one place. Update `CHANGELOG.md`.

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard. Every new screen state gets `expectAccessible()`.

| Criterion | Rule tests | Server tests | Browser tests, phone and desktop |
|---|---|---|---|
| AC-002.1 | Double press, next card | Oldest first, saved whole | Quickest path, what is selected and focused, double press |
| AC-002.2 | 0, 1, 500 and 501 characters, emoji, spaces only | Same limits refused | Each message, focus on the first, nothing cut |
| AC-002.3 | Note built, 10,000 and 10,001 | Saved note, too long refused | Message and "Use the original words" |
| AC-002.4 | Skipping, ending, late thoughts | | Skip, stop, Back, link, both answers, reload, unsaved thoughts |
| AC-002.5 | Undo and refilled card | Exactly as before, position, ticked since, repeated | Undo midway, on the ending, with a changed card |
| AC-002.6 | Each answer, same ID on a retry | Repeat, repeat with changes, two at once | Cut connection, lost answer, sorted elsewhere, ended session, second account |
| AC-002.7 | Grouping, hidden places, ties | Order | Desktop: five columns at 1280, seven scroll by keyboard (made-up answers) |
| AC-002.8 | | | Phone: one open, remembered after reload, forgotten, hidden |
| AC-002.9 | 5 seconds, pause, slow and failed saves | Done, undone, changed since, repeated | Tick, undo, several, last in a place, focus, leaving, failures |
| AC-002.10 | | | Empty both ways, failed load, 2,000 tasks |
| AC-002.11 | | | First screen, deep link, second browser within 60 seconds |
| AC-002.12 | | Every route from a second account, and the database role directly | |
| AC-002.13 | | | Desktop: each key, while typing, with a changed card, switched off |

Only a person can check: a real iPhone's keyboard with the card, selecting on tap, Back by swiping, and the 1-second load on the owner's phone. Those are in [validation](validation.md).

## Risks and stop points

| Risk | What we do |
|---|---|
| A real iPhone keyboard covers "File it" | The design follows the visible area, and the owner tries it before the merge |
| A fresh list arrives mid-change and brings a task back or moves the card | Rules in the design, each with a test |
| The preview's database gains the new columns while you try 001 | Older code still works with them |

Stop and ask when:

- the design's SQL or database permissions have to change
- a privacy test fails for a reason you can't explain
- an older test has to change for any reason other than Ready being the first screen, the two new menu items or the new shortcuts
- you want a new package
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
