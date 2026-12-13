# 002 Sort into Ready: validation

Validated on: 2026-12-13
Commit: 9c6d325

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-002.1 The quickest path | `tests/browser/sorting.spec.ts` (oldest first, next card, double press); `tests/server/sort-routes.test.ts` (repeat, two at once); `tests/browser/shortcuts.spec.ts` (Tab, number, Ctrl+Enter) | Pass |
| AC-002.2 Something is missing or too long | `tests/browser/sorting.spec.ts` (missing fields, focus, 501 characters); `tests/server/sort-routes.test.ts`; `src/shared/sort-card.test.ts` | Pass |
| AC-002.3 The original words are kept | `tests/browser/sorting.spec.ts` (note checked through the API); `tests/server/sort-routes.test.ts` (saved note, too long); `src/shared/sort-card.test.ts` (fast-check property) | Pass |
| AC-002.4 Skip, stop and finish | `tests/browser/sorting-leaving.spec.ts` (skip, end, Stop, Back, menu, both answers); `src/web/data/sort-session.test.ts` | Pass |
| AC-002.5 Undo a filed card | `tests/browser/sorting-trouble.spec.ts` (mid-card, ending, changed card, ticked elsewhere); `tests/server/sort-routes.test.ts`; `src/web/data/sort-session.test.ts` | Pass |
| AC-002.6 Trouble while sorting | `tests/browser/sorting-trouble.spec.ts` (failed save, saved but unanswered, sorted elsewhere, ended session, second account); `tests/server/sort-routes.test.ts`; `src/web/data/sort-session.test.ts` | Pass |
| AC-002.7 Ready on a desktop | `tests/browser/ready.spec.ts` (order, hidden places, five columns at 1280, sideways scroll from the keyboard); `src/shared/ready.test.ts` | Pass |
| AC-002.8 Ready on a phone | `tests/browser/ready.spec.ts` (one open, remembered, hidden remembered, first fallback) | Pass |
| AC-002.9 Tick and undo | `tests/browser/ready-ticks.spec.ts` (five seconds, pause, several, last task, focus, failures); `src/web/data/tick-list.test.ts`; `tests/server/sort-routes.test.ts` | Pass |
| AC-002.10 Nothing ready, a lot ready, or no connection | `tests/browser/ready.spec.ts` (empty both ways, failed load); `tests/browser/whole-journey.spec.ts` (2,000 Ready, failed list state) | Pass |
| AC-002.11 Ready comes first | `tests/browser/ready.spec.ts` (first screen, deep link, another device within 60 seconds without moving focus); `tests/browser/accounts.spec.ts`; `tests/browser/whole-journey.spec.ts` | Pass |
| AC-002.12 Nobody reaches anyone else's tasks or places | `tests/server/sort-routes.test.ts` (every new route from a second account); `tests/server/account-separation.test.ts` (database rules and the product role directly); `tests/server/database-rules.test.ts` | Pass |
| AC-002.13 Keyboard shortcuts | `tests/browser/shortcuts.spec.ts` (S, G then R and U, while typing, changed card, switch, numbers, Ctrl+Enter); `tests/browser/app-test.ts` uses Space for checkboxes | Pass |
| Logs hold nothing private | `tests/server/logs.test.ts` (sort route, words, note, place name, cookie) | Pass |
| Accessibility checks | `expectAccessible()` on every new screen state in the browser tests: axe WCAG 2.2 AA, 44-pixel targets, no sideways page scroll | Pass |

Output of `bash scripts/check.sh`:

```text
spec-gate: ok (002-sort-into-ready is Validated)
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

Evidence: the app was run from this branch through `scripts/dev.sh` and the private link. Screenshots were taken at an iPhone 15 viewport with touch and a 1280 by 800 desktop with keyboard and mouse. They are in `/tmp/opencode/002-phone-*.png` and `/tmp/opencode/002-desktop-*.png`. Real iPhones are covered under [Not verified](#not-verified).

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-002.1 The quickest path | Phone, touch | Caught a thought with a note, tapped Start sorting, chose Calls, pressed File it; the ending offered Ready | `002-phone-sort.png`, `002-phone-ready.png`; `sorting.spec.ts` | Pass |
| AC-002.1 The quickest path | Desktop, keyboard and mouse | Caught a thought, pressed S, Tab, 2, Ctrl+Enter; the card was selected and filed | `002-desktop-sort.png`, `002-desktop-ready.png`; `sorting.spec.ts`, `shortcuts.spec.ts` | Pass |
| AC-002.2 Something is missing or too long | Phone, touch | Cleared the first step and pressed File it: both messages showed beside the fields and focus moved to the first step. 501 characters were never cut | `002-phone-sort-errors.png`; `sorting.spec.ts` | Pass |
| AC-002.2 Something is missing or too long | Desktop, keyboard and mouse | Same, by keyboard; focus moved to the first missing field | `sorting.spec.ts` | Pass |
| AC-002.3 The original words are kept | Phone, touch | Changed the first step, filed, and read the task's note back: original words, blank line, old note | `sorting.spec.ts` | Pass |
| AC-002.3 The original words are kept | Desktop, keyboard and mouse | Same; a note past 10,000 says so and offers Use the original words | `sorting.spec.ts`, `sort-routes.test.ts` | Pass |
| AC-002.4 Skip, stop and finish | Phone, touch | Skipped both loose ends, saw "2 skipped", went to Ready, reopened sorting and saw the oldest first. Skip and Stop asked first on a changed card | `sorting-leaving.spec.ts` | Pass |
| AC-002.4 Skip, stop and finish | Desktop, keyboard and mouse | Back and a menu link asked first; Keep editing stayed, Discard left | `sorting-leaving.spec.ts` | Pass |
| AC-002.5 Undo a filed card | Phone, touch | Filed a card, pressed Undo; the card reopened with the first step and place filled in | `002-phone-ticked.png`; `sorting-trouble.spec.ts` | Pass |
| AC-002.5 Undo a filed card | Desktop, keyboard and mouse | Undo on the ending and with a changed card; a tick elsewhere makes undo say so | `sorting-trouble.spec.ts` | Pass |
| AC-002.6 Trouble while sorting | Phone, touch | A failed save kept the card and offered Try again; sign-in opened in place after the session ended | `sorting-trouble.spec.ts` | Pass |
| AC-002.6 Trouble while sorting | Desktop, keyboard and mouse | A saved-but-unanswered try filed once on retry; a task sorted elsewhere moved on | `sorting-trouble.spec.ts` | Pass |
| AC-002.7 Ready on a desktop | Desktop, keyboard and mouse | Places showed in order as columns, empty ones hidden; five fit at 1280 and the box takes keyboard focus | `002-desktop-ready.png`; `ready.spec.ts` | Pass |
| AC-002.8 Ready on a phone | Phone, touch | Places stacked with counts, one open; the choice survived a reload, a hidden choice fell back to the first | `002-phone-ready.png`; `ready.spec.ts` | Pass |
| AC-002.9 Tick and undo | Phone, touch | Ticked the last task, saw it struck through with Undo, then undid it; the place stayed until it went | `002-phone-ticked.png`; `ready-ticks.spec.ts` | Pass |
| AC-002.9 Tick and undo | Desktop, keyboard and mouse | Several ticks each kept their five seconds; focus moved to the next task when one went | `002-desktop-ticked.png`; `ready-ticks.spec.ts` | Pass |
| AC-002.10 Nothing ready, a lot ready, or no connection | Phone, touch | New account showed Nothing is ready and the catching box; a loose end offered Start sorting; 2,000 Ready tasks showed | `002-phone-ready-empty.png`; `ready.spec.ts`, `whole-journey.spec.ts` | Pass |
| AC-002.10 Nothing ready, a lot ready, or no connection | Desktop, keyboard and mouse | Same empty states, and a failed load with a list kept it and said it might be old | `ready.spec.ts`, `whole-journey.spec.ts` | Pass |
| AC-002.11 Ready comes first | Phone, touch | Creating an account and opening the app both landed on Ready; an opened Unsorted link stayed | `ready.spec.ts`, `accounts.spec.ts` | Pass |
| AC-002.11 Ready comes first | Desktop, keyboard and mouse | Same, and /sign-in while signed in returned to Ready | `ready.spec.ts`, `accounts.spec.ts` | Pass |
| AC-002.13 Keyboard shortcuts | Desktop, keyboard and mouse | S and G then R opened the screens; numbers chose a place; Ctrl+Enter filed; typing and a changed card made them do nothing; ? listed them | `shortcuts.spec.ts` | Pass |

## Still works

Signing up, in and out, catching, "Not saved", two accounts in one browser, and the other device from 001. All browser and server tests from 001 still pass in `bash scripts/check.sh`, plus the whole journey now catches, sorts, ticks and undoes before opening Settings.

A sideways phone at 844 by 390 uses the 720-pixel layout: Ready showed two columns and the catching box stayed usable (`/tmp/opencode/002-phone-landscape-ready.png`).

## Independent review

Reviewed by `opencode-go/glm-5.3-flash` (high), a different model family from the builder, against base `1155566`. It found no security, privacy, accessibility or scope drift. Five defects and two test gaps were found and closed:

| Finding | Fix |
|---|---|
| Undo retry made a fresh change ID, so a saved-but-unanswered undo said "changed on another device" | Kept the first undo change ID on the filed card; unit and browser retry tests added |
| A failed load of loose ends showed "All sorted" | The card now says "Couldn't load your loose ends." and offers Try again; browser test added |
| An answer arriving after sorting closed could reopen a card or leave a stale ending | Closing bumps an epoch, and both saving and undo ignore late answers; unit tests added |
| `dropGone` never dropped a failed tick because every ticked ID was passed back in | Only saved ticks keep their five seconds; a failed tick gone from a fresh list is dropped; unit tests updated |
| A task sorted elsewhere stayed in the cached Unsorted list and count | The cache drops it as soon as the server proves it is gone; the desktop menu count is asserted |
| AC-002.7 keyboard sideways scroll was not exercised | The ready test narrows the box and checks ArrowRight moves `scrollLeft` |
| AC-002.11 another device's change without moving focus was not exercised | The ready test files on a second page, advances 60 seconds, and checks the new task and unchanged focus |

One observation was accepted, not changed: a lost-answer tick retry can re-tick a task another device just undid. That matches the agreed design, which protects only undo with `undoes`; it is recorded as risk 10.

## For the owner to try

1. Phone: catch a thought, start sorting, tap a place and File it; tick it on Ready, then Undo.
2. Phone: open the card, tap the first step to select it, and check File it stays above the keyboard.
3. Desktop: press S, Tab, 2, Ctrl+Enter; then G then R.
4. Desktop: open Ready at 1280 pixels and scroll five columns sideways with the keyboard.
5. Either: change a card and press Back, a menu link, Skip or Stop to see the question.

## Not verified

- A real iPhone: its keyboard over the card, selecting the first step on tap, and Back by swiping.
- The 1-second Ready load on the owner's phone over the private network; the automated run only records its own timing.
- Seven columns scrolling sideways: the five default places fit, and more than five needs place editing in feature 009.
- The screenshots are headless browser captures at phone and desktop sizes, not a physical device.
