# 003 Other lists: validation

Validated on: 2026-12-13
Commit: 10e045f

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-003.1 Someone else has it | `tests/browser/sorting-other.spec.ts` (name filed, label changes, sides kept, missing name); `src/web/data/sort-session.test.ts`; `tests/server/other-list-routes.test.ts` (name, no place, today in the account's zone) | Pass |
| AC-003.2 Three quick buttons | `tests/browser/sorting-other.spec.ts` (More actions, untouched card, failed action, retry); `src/web/data/sort-session.test.ts` (name refused, stale card); `tests/server/other-list-routes.test.ts` (Later, Done, Delete keep their fields) | Pass |
| AC-003.3 Undo covers all four | `tests/browser/sorting-other.spec.ts` (Delete and the ending); `src/web/data/sort-session.test.ts` (reopened card, place kept, a task moved elsewhere, Skip during undo); `tests/server/other-list-routes.test.ts` (undo, change elsewhere) | Pass |
| AC-003.4 With others | `tests/browser/with-others.spec.ts` (order, name and day, Done, Take it back, stale action, empty, failed load, retry); `tests/server/list-routes.test.ts` (order and fields) | Pass |
| AC-003.5 Later | `tests/browser/later.spec.ts` (newest first, place, Make ready, Delete, empty, failed load); `tests/server/list-routes.test.ts` | Pass |
| AC-003.6 Done and reopening | `tests/browser/done.spec.ts` (newest first, Reopen with and without a place, cancel, empty, failed load); `tests/server/list-routes.test.ts` (90 days at the UTC and Kiritimati edges); `tests/server/move-between-lists.test.ts` | Pass |
| AC-003.7 Trash | `tests/browser/trash.spec.ts` (30 days left, restore to each state, restore answer, place gone, not found, changed elsewhere, empty, failed load); `tests/server/move-between-lists.test.ts` (all four states, Anywhere, 30-day purge, not found); `tests/server/account-separation.test.ts` (delete grant) | Pass |
| AC-003.8 Open any task | `tests/browser/task-page.spec.ts` (phone page, desktop panel, edits, failure, state change, who has it, safe note link, words not codes, not found, emptied Trash); `tests/server/edit-task.test.ts` (partial fields, two at once, last wins, another account); `tests/browser/whole-journey.spec.ts` | Pass |
| AC-003.9 Finding the lists | `tests/browser/more.spec.ts` (four counts, current list marked, Back, failed counts, retry); `tests/browser/later.spec.ts` (G then L); `tests/server/list-routes.test.ts` (counts match lists) | Pass |
| Logs hold nothing private | `tests/server/logs.test.ts` (words, note, name, place name, email, password and cookie across catch, sort, hand-over and edit, including a 500) | Pass |
| Accessibility checks | `expectAccessible()` on every new screen state in the browser tests: axe WCAG 2.2 AA, 44-pixel targets, no sideways page scroll | Pass |

Output of `bash scripts/check.sh`:

```text
spec-gate: ok (003-other-lists is Validated)
  ok    format and lint
  ok    types
  ok    boundaries
  ok    secrets
  ok    ruled-out words
  ok    database
  ok    rule and server tests
  ok    browser tests, phone and desktop
  ok    dependency audit
check: ok
```

## Device checks

Evidence: the app was run from this branch through `scripts/dev.sh` and the private link. Screenshots were taken at an iPhone 15 viewport with touch and a 1280 by 800 desktop with keyboard and mouse. They are in `/tmp/opencode/device-003-phone-*.png` and `/tmp/opencode/device-003-desktop-*.png`. Real iPhones are covered under [Not verified](#not-verified).

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-003.1 Someone else has it | Phone, touch | Filed one card, then tapped Someone else: the field became "What you're waiting for", typing Sam and filing showed "Filed with Sam"; With others showed Sam and the day | `device-003-phone-04-filed-with-sam.png`, `device-003-phone-08-with-others.png`; `sorting-other.spec.ts` | Pass |
| AC-003.1 Someone else has it | Desktop, keyboard and mouse | Same card driven with Space and Enter; switching sides kept the place and the name; a missing name moved focus beside it | `sorting-other.spec.ts` | Pass |
| AC-003.2 Three quick buttons | Phone, touch | More actions opened Keep for later, Already done and Delete; each moved the card and said so | `sorting-other.spec.ts` | Pass |
| AC-003.2 Three quick buttons | Desktop, keyboard and mouse | The same three by keyboard on an untouched card; a failed action kept the card and offered Try again | `sorting-other.spec.ts` | Pass |
| AC-003.3 Undo covers all four | Phone, touch | Undo after Delete reopened the card; Undo on the ending reopened the last card with its place still chosen | `device-003-phone-05-undo-reopened-the-card.png`, `device-003-phone-06-undo-at-the-end.png`; `sorting-other.spec.ts` | Pass |
| AC-003.3 Undo covers all four | Desktop, keyboard and mouse | The same two undos by keyboard; a change elsewhere said so and did nothing; Skip did nothing while Undo was in flight | `sorting-other.spec.ts`, `sort-session.test.ts` | Pass |
| AC-003.4 With others | Phone, touch | Longest wait first with Sam and the hand-over day; opened the task and saw "With Sam since 13 Dec" and no place; Take it back asked for a place and cancelling left it; Done removed it | `device-003-phone-08-with-others.png`, `device-003-phone-08b-task-with-someone.png`; `with-others.spec.ts` | Pass |
| AC-003.4 With others | Desktop, keyboard and mouse | The same list and actions by keyboard; a stale action said so and reloaded; empty and failed states offered Try again | `device-003-desktop-08-with-others.png`; `with-others.spec.ts` | Pass |
| AC-003.5 Later | Phone, touch | Newest first with its place; Make ready asked for Home and moved it; Delete moved one to Trash | `device-003-phone-09-later.png`; `later.spec.ts` | Pass |
| AC-003.5 Later | Desktop, keyboard and mouse | Same by keyboard, including a failed load that kept the list and offered Try again | `later.spec.ts` | Pass |
| AC-003.6 Done and reopening | Phone, touch | Done showed the finished task (the day is no longer printed, see the review), Reopen asked for Computer and moved it to Ready | `device-003-phone-10-done.png`; `done.spec.ts` | Pass |
| AC-003.6 Done and reopening | Desktop, keyboard and mouse | Same by keyboard; cancelling the place left it Done; the 90-day edge is covered in the server tests | `done.spec.ts`, `list-routes.test.ts` | Pass |
| AC-003.7 Trash | Phone, touch | Trash showed 30 days left; Restore put it back in Unsorted and said "Restored."; a place-gone restore says Anywhere and one older than 30 days says it is gone | `device-003-phone-11-trash.png`, `device-003-phone-13-unsorted-after-restore.png`; `trash.spec.ts` | Pass |
| AC-003.7 Trash | Desktop, keyboard and mouse | Same by keyboard; changed elsewhere left the row and said so | `device-003-desktop-11-trash.png`; `trash.spec.ts` | Pass |
| AC-003.8 Open any task | Phone, touch | Opened Read the manual from Ready: a full page with words, note, place and state; the labelled note preview opened its web address safely; Save changes said Saved; Close returned to the list | `device-003-phone-12-task-page.png`; `task-page.spec.ts` | Pass |
| AC-003.8 Open any task | Desktop, keyboard and mouse | The same task opened in a panel beside its list; Close returned focus to the row; a refused field said "Pick a place." rather than a code | `device-003-desktop-12-task-page.png`; `task-page.spec.ts` | Pass |
| AC-003.9 Finding the lists | Phone, touch | More showed 1 in each of the four lists; the lists opened from it; Back returned | `device-003-phone-07-more.png`, `device-003-phone-10-done.png`; `more.spec.ts` | Pass |
| AC-003.9 Finding the lists | Desktop, keyboard and mouse | Counts matched; the list More was opened from was marked and Back returned there; a failed count kept the links and offered Try again | `more.spec.ts` | Pass |

## Still works

Signing up, in and out, catching, sorting, Ready, ticks, undo and the shortcuts from 001 and 002 still pass in `bash scripts/check.sh`. The whole journey now catches, hands over, keeps, finishes, edits, reopens and restores before opening Settings.

One behaviour changed on purpose: a Ready task's words now open the task (AC-003.8), while ticking stays on the box, which is still a 44-pixel target. Tapping the words no longer ticks. No 002 requirement says the words tick, and opening any task needs a way in. The reviewer flagged it, and it is recorded here for the owner.

## Independent review

Reviewed by `opencode-go/glm-5.3-flash`, a different model family from the builder, against base `ea404bb`. It found no security, privacy or scope drift, and confirmed R-002 account separation, the delete grant, the 30-day purge, restore and log rules. Findings closed:

| Finding | Fix |
|---|---|
| A restore's answer was rendered inside the row, so "its place was gone, so it is in Anywhere" vanished with the row | The answer is a list-level status above the rows; browser tests for a normal restore, place gone and not found |
| The task screen never showed who has it, though the screen table says it does | Shows "With Sam since 13 Dec"; the first-step label becomes "What you're waiting for"; no place field for Unsorted or With others |
| The "What you're waiting for" label fix was uncommitted | Committed before the review's fixes |
| Restore after 30 days and a changed task shared one message, and the task page offered a doomed retry | Not found says "It's gone. Trash keeps things for 30 days."; changed says so; both tested |
| A 409 `wrong_state` from a list action fell through to "Not saved." and retried forever | Treated like changed: says so and reloads the list; browser test added |
| A quick action with a name the server refused looped with no field error | The invalid answer lands beside the name and the card stays; a stale card moves on; unit tests added |
| Raw field codes could reach the screen, and a place was offered where the server refuses it | Codes are mapped to words; the place field is hidden for Unsorted and With others; the place question has its own radio group; browser test added |
| Done and Trash printed a UTC day, which is the wrong day far from UTC | The day is no longer printed (Done and Trash do not require it); With others still shows its plain hand-over day |
| Undo and Skip could race, and a reopened but untouched card counted as changed | Skip is ignored while Undo is in flight; reopened alone no longer counts as a change; unit tests added |
| Done given a name dropped the task's place, against the design | Done keeps the place, name and day; server test updated to the rule |
| The list someone came from was not marked on More | The More link carries the list; that link is marked; Back returns there; browser test added |
| `specs/architecture.md` said Trash was cleaned hourly, and the migration undo left two indexes | The doc now says at start and daily (sessions hourly); the migration undo drops both indexes |
| The task panel carried a second `<h1>` | The sibling list uses `<h2>` |
| A Ready task's words link changed 002's tap-to-tick gesture | Accepted and recorded above; ticking remains on the box |

Observations accepted without change:

- The desktop panel's left side is a reduced list (words only), not the full list with its row actions. It is a navigation aid; the list itself is one Close away.
- The 90-day Done edge and restoring to each state are covered by server tests rather than browser tests; the browser tests cover the phone and desktop paths around them.
- Some place radios are clicked with `force: true` in tests because the real input is transparent over the coloured button. That is a test artefact, not a product defect.
- A legitimate immediate "File it" press can be swallowed by the 500 ms double-press guard. This is 002 behaviour, unchanged.

## For the owner to try

1. Phone: catch a thought, start sorting, tap Someone else, type a name and File it. Open it from With others.
2. Phone: on a card, open More actions and press Keep for later; then Undo.
3. Phone: open More, then Later, then Make ready on a task with no place.
4. Desktop: open a task from Later, change its note, Save changes and Close; focus should return to the row.
5. Either: delete a task, restore it from Trash, and read the answer.

## Not verified

- A real iPhone: its keyboard over the task page and the note link opening in a real browser tab.
- The private link on the owner's own phone and desktop, rather than the headless browser at those sizes.
- A 30-day wall-clock wait: the cut-off, purge and not-found path are tested with a moved clock.
- A place actually deleted from the database through the UI; feature 009 owns place editing, so the browser test mocks the restored answer and the server test covers the rule.
- The owner's existing account data; all device checks used fresh accounts.
