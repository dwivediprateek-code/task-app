# 001 Catch thoughts: validation

Validated on: 2026-12-13
Commit: 2bbb2d3

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-001.1 Create an account | `tests/server/accounts.test.ts`, `src/shared/account-details.test.ts`, `tests/browser/accounts.spec.ts` | Pass |
| AC-001.2 Sign in and out | `tests/server/session-routes.test.ts`, `tests/browser/accounts.spec.ts`, `tests/browser/settings.spec.ts` | Pass |
| AC-001.3 Stay signed in | `tests/server/accounts.test.ts`, `tests/browser/accounts.spec.ts` (a fresh browser with the saved cookies) | Pass |
| AC-001.4 Nobody sees anyone else's thoughts | `tests/server/account-separation.test.ts`, `tests/server/task-routes.test.ts`, `tests/server/every-route.test.ts` | Pass |
| AC-001.5 Catch a thought | `src/shared/split-thought.test.ts`, `tests/server/task-routes.test.ts`, `tests/browser/thoughts.spec.ts`, `tests/browser/whole-journey.spec.ts` (2,000) | Pass |
| AC-001.6 Long and pasted text | `src/shared/split-thought.test.ts`, `tests/server/task-routes.test.ts`, `tests/browser/thoughts.spec.ts` | Pass |
| AC-001.7 Nothing is lost or doubled | `src/web/data/unsaved-thoughts.test.ts`, `src/web/data/request.test.ts` (10 seconds), `tests/server/task-routes.test.ts`, `tests/browser/thoughts.spec.ts` | Pass |
| AC-001.8 See it on the other device | `tests/browser/keeping-up.spec.ts` | Pass |
| AC-001.9 Both devices are complete | `tests/browser/whole-journey.spec.ts`, `tests/browser/shortcuts.spec.ts` | Pass |
| AC-001.10 Good neighbour | `src/server/http/own-address.test.ts`, `tests/server/session-routes.test.ts`, `tests/server/build-server.test.ts`, `tests/server/main.test.ts` | Pass |
| AC-001.11 Signed out with something unsaved | `src/web/data/unsaved-thoughts.test.ts`, `tests/browser/settings.spec.ts` | Pass |
| AC-001.12 Two accounts in one browser | `tests/browser/other-account.spec.ts`, `tests/server/task-routes.test.ts`, `tests/server/every-route.test.ts` | Pass |
| Logs hold nothing private | `tests/server/logs.test.ts`, `src/server/http/errors-and-logs.test.ts` | Pass |
| Accessibility checks | `expectAccessible()` in every browser test | Pass |

Output of `bash scripts/check.sh`:

```
spec-gate: ok (001-catch-thoughts is Implementing)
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

The app was opened through the preview link and used at 390 by 844 (phone, touch) and 1280 by 800 (desktop, keyboard and mouse). Screenshots are in `/tmp/opencode/validation/`. The same journeys run in the browser tests on the phone and desktop projects.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-001.1 Create an account | Phone, touch | Sign-up screen, the notice, a bad email, then create an account | `phone-sign-up.png`, `phone-sign-up-error.png`, `phone-unsorted-empty.png`; `accounts.spec.ts` | Pass |
| AC-001.1 Create an account | Desktop, keyboard and mouse | Sign in to the account made above; sign-up covered by the browser test | `desktop-sign-in.png`; `accounts.spec.ts` | Pass |
| AC-001.2 Sign in and out | Phone, touch | Signed in from the same account; sign-out and Back covered by the browser test | `settings.spec.ts` (phone) | Pass |
| AC-001.2 Sign in and out | Desktop, keyboard and mouse | Sign-in; sign-out and Try again with no connection | `desktop-sign-in.png`; `settings.spec.ts` (desktop) | Pass |
| AC-001.3 Stay signed in | Phone, touch | A fresh browser with the saved cookies shows Unsorted | `accounts.spec.ts` "still signed in after the browser is closed" (phone) | Pass |
| AC-001.3 Stay signed in | Desktop, keyboard and mouse | The same, in a fresh desktop browser | same test (desktop) | Pass |
| AC-001.5 Catch a thought | Phone, touch | Two thoughts added with Add; box cleared and kept focus | `phone-unsorted.png`; `thoughts.spec.ts`, `whole-journey.spec.ts` | Pass |
| AC-001.5 Catch a thought | Desktop, keyboard and mouse | The same with Enter and the Add button; 2,000 thoughts | `desktop-unsorted.png`; `whole-journey.spec.ts` | Pass |
| AC-001.6 Long and pasted text | Phone, touch | First line as the thought, the rest behind Note | `phone-note-open.png`; `thoughts.spec.ts` | Pass |
| AC-001.6 Long and pasted text | Desktop, keyboard and mouse | Note opened with the keyboard; too-long note refused | `thoughts.spec.ts` (desktop) | Pass |
| AC-001.7 Nothing is lost or doubled | Phone, touch | Cut connection, Not saved, Try again; double Enter | `thoughts.spec.ts`, `settings.spec.ts` (phone) | Pass |
| AC-001.7 Nothing is lost or doubled | Desktop, keyboard and mouse | The same, with the keyboard | `thoughts.spec.ts`, `settings.spec.ts` (desktop) | Pass |
| AC-001.8 See it on the other device | Phone, touch | Another tab's thought arrives within 60 seconds, box untouched | `keeping-up.spec.ts` (phone) | Pass |
| AC-001.8 See it on the other device | Desktop, keyboard and mouse | The same, plus the failed check's "may be out of date" line | `keeping-up.spec.ts` (desktop) | Pass |
| AC-001.9 Both devices are complete | Phone, touch | The whole journey by touch; no sideways scrolling upright or sideways | `phone-landscape-unsorted.png`, `whole-journey.spec.ts` | Pass |
| AC-001.9 Both devices are complete | Desktop, keyboard and mouse | The whole journey by keyboard and by mouse; N, G then U and ? | `desktop-shortcut-dialog.png`, `whole-journey.spec.ts`, `shortcuts.spec.ts` | Pass |
| AC-001.10 Good neighbour | Phone, touch | The private link opened and served this branch | `curl` to the link returned 200; the browser used the link | Pass |
| AC-001.10 Good neighbour | Desktop, keyboard and mouse | The link list is the same before and after (see below) | `preview-link.sh list` diff, headers and 127.0.0.1 tests | Pass |
| AC-001.11 Signed out with something unsaved | Phone, touch | Sign out with Not saved asks; ended session says how many are waiting | `settings.spec.ts` (phone) | Pass |
| AC-001.11 Signed out with something unsaved | Desktop, keyboard and mouse | Both choices; same account resumes, another discards | `settings.spec.ts` (desktop) | Pass |
| AC-001.12 Two accounts in one browser | Phone, touch | A second tab changes account; Continue discards and opens it | `other-account.spec.ts` (phone) | Pass |
| AC-001.12 Two accounts in one browser | Desktop, keyboard and mouse | The same, including signing out | `other-account.spec.ts` (desktop) | Pass |

AC-001.4 has nothing to see on screen, so server tests cover it.

## Only a person or this computer can check

| Check | Evidence | Result |
|---|---|---|
| Links in `bash scripts/preview-link.sh list` are the same before and after | Same three links: `:10443` → 4310 (this app), `:443` → 5984, `:8443` → 3100 | Pass |
| The server listens only on 127.0.0.1 | `tests/server/main.test.ts` starts the real server and fails on any other address | Pass |
| A 360-pixel-wide phone works without sideways scrolling | `whole-journey.spec.ts` uses 360 by 780; the preview was also checked at 844 by 390 | Pass |
| Unsorted with 2,000 thoughts shows within 1 second on the owner's phone | The browser test on this computer loaded 2,000 and added a thought within 200 ms; the owner's phone is still to try | Not checked on the phone |
| Real iPhone: the keyboard hides nothing, and the password manager works | Playwright's WebKit phone project is the closest so far; a real iPhone is still to try | Not checked |

## Still works

The health check that came before this feature still passes in `tests/server/build-server.test.ts` and `tests/server/main.test.ts`. There was no earlier screen to break.

## Independent review

Reviewer: **GLM-5.3-Flash** (`opencode`, high effort), a different model family from the builder. It read the branch against the requirements, plan, design, product spec, architecture, conventions and ADRs. **Verdict: sign-in and account separation are safe to merge.** It confirmed the account header is captured at send time and checked against the session, that a mid-flight account change gives 409 and never a cross-account save, and that the database rules hold when the code forgets.

What it found, and what was done:

| Finding | Severity | What was done |
|---|---|---|
| The browser suite did not test a used email (including the offered sign-in) or a double press | Major | Added both to `accounts.spec.ts`; pass on phone and desktop |
| Any unique violation in sign-up was reported as a used email | Minor | Now checks the email's own constraint; anything else is thrown |
| A session whose account was gone kept and renewed its cookie | Minor | `GET /api/session` now clears the cookie |
| A database outage during boot clean-up stopped the server | Minor | Boot and hourly clean-up tolerate it; `/api/health` reports it |
| The 10-second give-up had no test | Minor | Added `src/web/data/request.test.ts` |
| The reload warning had no test | Minor | `thoughts.spec.ts` now proves the event is prevented while unsaved |
| The 2,000-thought add was asserted under 2 s, not 200 ms | Minor | The page-side measurement now holds to 200 ms and passes |
| `/sign-up` while signed in was untested | Minor | Added to `accounts.spec.ts` |
| The server trims words but not notes | Cosmetic | Deliberate: the screen's splitter already trims, and neither R-003 nor AC-001.6 asks the server to; recorded here |

It also noted 360 pixels and the 127.0.0.1-only listen; both are already covered (`whole-journey.spec.ts` sets 360 by 780, and `main.test.ts` proves the real server answers on no other address).

## For the owner to try

1. **Phone:** open the link, tap Create an account, then add two thoughts, one with a second line.
2. **Phone:** rotate sideways while typing, then turn the phone into landscape with the box open.
3. **Desktop:** press N, type, press Enter, then G then U, and ? for the list.
4. **Desktop:** open Settings, switch shortcuts off, reload, and check ? does nothing.
5. **Both:** add a thought on one device and watch the other within a minute.

## Not verified

- A real iPhone's Safari keyboard, and a real iPhone's 1-second load with 2,000 thoughts.
- Safari signing in at `http://127.0.0.1:4310` (the cookie always asks for HTTPS, which is intended).
- The independent review ran on the branch, not on a real device; every finding is listed above.
