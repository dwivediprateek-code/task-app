# 007 Account safety: validation

Status: Validated
Validated on: 2026-12-15
Commit: 08046f9

## Automated

| Criterion | Test | Result |
|---|---|---|
| AC-007.1 Change the password | `tests/server/password-routes.test.ts` "AC-007.1 changing the password" (this session stays, other sessions end, only the new password signs in, same password again); `tests/server/password-links.test.ts` "using a link signs this browser in, ends every earlier session, and sets the new password"; `tests/browser/change-password.spec.ts` "changing the password signs out another browser and keeps its waiting thought", "reopening clears the old message, and Change password cannot close while saving", and "Change password opens with focus; Cancel and success return focus and empty the boxes"; `tests/browser/whole-journey.spec.ts` "change the password, forget it, get back in by link, and tasks are still there" | Pass |
| AC-007.2 A password change that doesn't work | `tests/server/password-tries.test.ts`; `tests/server/password-routes.test.ts` "AC-007.2 a password change that doesn't work" (wrong current, length first, own pause, same password again, two at once, signed out in another tab, second account, held sign-in); `tests/browser/change-password.spec.ts` each problem, double press, no answer, pause, focus and Cancel | Pass |
| AC-007.3 Pause after failed tries | `tests/server/password-tries.test.ts` (9 and 10, 14:59/15:00, rounded up, 15 at most, 60 at once, spellings, another email, old tries); `tests/server/accounts.test.ts` "AC-007.3 pause after failed tries"; `tests/server/session-routes.test.ts` "AC-007.3 pause over HTTP"; `tests/server/password-routes.test.ts` "the 10th failed sign-in says paused even when a password change won the race"; `tests/browser/accounts.spec.ts` "after 10 failed tries sign-in pauses, and what was typed stays" | Pass |
| AC-007.4 Make a reset link | `tests/server/password-links.test.ts` "AC-007.4 making a reset link" (only a hash, newer replaces older, no account); `tests/server/commands.test.ts` "AC-007.4 the password-link command" and preview script (output, https choice, preview link never used by live, local warning, unknown/no email/no database, second link ends first) | Pass |
| AC-007.5 Use a reset link | `tests/server/password-links.test.ts` "AC-007.5 using a reset link" (59:59/1 hour, checking and wrong length don't use it up, every session ends, signed out/same/other account, two at once, Settings race both ways, held sign-in, both pauses end, only a hash stored); `tests/server/password-routes.test.ts` held sign-in; `tests/browser/new-password.spec.ts` including "a second link opened while a save is on its way is not cleared by the first answer"; `tests/browser/change-password.spec.ts` "if Settings loses to a reset link, it says the current password no longer works"; `tests/browser/session-swap.spec.ts`; `tests/browser/whole-journey.spec.ts` | Pass |
| AC-007.6 A link that no longer works | `tests/server/password-links.test.ts` "AC-007.6 a link that no longer works" (59:59/1 hour, every dead cause same answer and changes nothing); `tests/browser/new-password.spec.ts` dead link, no answer, Try again and same payload, double press, wrong length, not connected | Pass |
| AC-007.7 Help on the sign-in page | `tests/browser/accounts.spec.ts` "AC-007.7 the sign-in page always says how to get a reset link" | Pass |
| AC-007.8 Remove an account | `tests/server/remove-account.test.ts` "AC-007.8 removing an account" (full account, every table with `account_id` read from the database, other account unchanged, wrong/empty/closed/killed input, no/unknown email, tries gone, open session 401, held sign-in, signing up again starts empty); `tests/server/database-rules.test.ts` R-001 roles; `tests/browser/remove-account.spec.ts` "a device still open shows sign-in after its account is removed" | Pass |
| Logs and stored data hold no password, link secret or readable email | `tests/server/logs.test.ts` every new route and a 500 from each; `tests/server/password-tries.test.ts` subjects are SHA-256 hashes; `tests/server/password-links.test.ts` only a 32-byte hash stored; `tests/server/remove-account.test.ts` tries removed with the account | Pass |
| The database change only adds, and existing sessions keep working | `migrations/0008_account_safety.sql` adds two tables and one column permission; `tests/server/database-rules.test.ts` roles; all earlier account and session tests unchanged except the allowed cookie test; every existing browser journey still passes | Pass |
| Accessibility checks | `expectAccessible()` on every new screen state in `accounts.spec.ts`, `change-password.spec.ts`, `new-password.spec.ts` and `whole-journey.spec.ts` on phone, phone-android, desktop and desktop-firefox | Pass |

Output of `bash scripts/check.sh`:

```
spec-gate: ok (007-account-safety is Validated)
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

All rule and server tests, and all browser tests on phone, phone-android, desktop and desktop-firefox, pass. The tree was clean at commit `c481db1`.

## Device checks

Driven with Playwright's Chromium against the preview running this branch through https://prateek-ubuntu.tailbfa444.ts.net:10443: 393 × 852 with touch only for the phone, 1280 × 720 with the keyboard and mouse for the desktop, and sideways passes at 852 × 393. A first-time account each time, with no instructions. Screenshots are in `/tmp/opencode/007`.

| Criterion | Device and input | Steps | Evidence | Result |
|---|---|---|---|---|
| AC-007.1 Change the password | Phone, touch | Settings → Change password; wrong current, short new, then valid new; reopen; Cancel | `phone-settings.png`, `phone-change-open.png`, `phone-change-success.png`, `phone-landscape-change.png` | Pass. Button sits under the email with `aria-expanded`; two boxes each with Show; success closes, says "Password changed. Your other devices are signed out.", boxes are empty on reopen, focus returns to the button. Landscape has no sideways scroll (0 px) |
| AC-007.1 Change the password | Desktop, keyboard and mouse | Same with keyboard to type and Enter to submit; reopen and Cancel | `desktop-settings.png`, `desktop-change-open.png`, `desktop-change-success.png` | Pass. Focus moves into Current password on opening and back to Change password on success and Cancel; boxes empty on reopen; paste works |
| AC-007.2 A password change that doesn't work | Phone, touch | Wrong current password; short new password with changed current; values kept | `phone-change-wrong.png`, `phone-change-length.png` | Pass. "That isn't your current password." and "Use 10 to 128 characters" sit beside their boxes and keep what was typed; double press, no answer and pause were checked by `change-password.spec.ts` on the phone set-ups |
| AC-007.2 A password change that doesn't work | Desktop, keyboard and mouse | Wrong current password; short new password | `desktop-change-wrong.png`, `desktop-change-length.png` | Pass. Same messages beside the boxes, keeping typed values; the other cases are covered by `change-password.spec.ts` on the desktop set-ups |
| AC-007.3 Pause after failed tries | Phone, touch | 10 wrong sign-in tries (9 answer 401, the 10th 429), then the right password | `phone-sign-in-paused.png` | Pass. Refused with "Too many tries for this email. Try again in 15 minutes." and the email and password stay in the boxes |
| AC-007.3 Pause after failed tries | Desktop, keyboard and mouse | 10 wrong sign-in tries, then the right password | `desktop-sign-in-paused.png` | Pass. Same pause message and typed values kept; unknown emails, restarting and 60 at once are covered by server tests |
| AC-007.4 Make a reset link | This computer, command | `npm run password-link -- <email>` | Command output: `Copy: preview`, `Email: <email>`, `Link: <redacted>`, `Stops working: 2026-12-15T04:40:30.194Z` | Pass. Prints the copy, email, one private link and when it stops; the secret was never written to a file or log. The second command call printed a new link, ending the first (also `tests/server/commands.test.ts`) |
| AC-007.4 Make a reset link | The link opened on a phone, touch | Open the printed link on the phone while signed out | `phone-reset-link-open.png`, `phone-landscape-reset.png` | Pass. Shows "For <email>" and one New password box; the secret is gone from the address bar (ends at `/new-password`); opening did not use it up, because the desktop opened the same link next; landscape has no sideways scroll (0 px) |
| AC-007.4 Make a reset link | The link opened on a desktop, keyboard and mouse | Open the same link on the desktop; another link while signed in to a different account | `desktop-reset-link-open.png`, `desktop-reset-link-other-account.png` | Pass. Shows the account email and one New password box whether signed out or signed in to another account; secret out of the address bar |
| AC-007.5 Use a reset link | Phone, touch | From a paused signed-out sign-in, open the link, choose a new password, Save | `phone-reset-ready.png`, `phone-still-works.png` | Pass. Lands on Ready signed in to the account; the old password is changed and the new one signs in; a caught thought saves. The link no longer works afterwards |
| AC-007.5 Use a reset link | Desktop, keyboard and mouse | Signed in to another account, open the link, paste a new password, Save | `desktop-reset-ready.png` | Pass. Moves to the link's account and Ready; paste worked. Tabs on the old/same account are covered by `session-swap.spec.ts` and `new-password.spec.ts` on all four set-ups |
| AC-007.6 A link that no longer works | Phone, touch | Reopen a used link; abort a save; abort opening the link | `phone-dead-link.png`, `phone-link-unconfirmed.png`, `phone-link-not-connected.png` | Pass. Dead link says "This link no longer works. Ask whoever runs this app for a new one." and offers Sign in; no answer says the new password may already be set, keeps what was typed, offers Try again and Sign in; not connected says "Not connected" and Try again |
| AC-007.6 A link that no longer works | Desktop, keyboard and mouse | Same three states with the keyboard and mouse | `desktop-dead-link.png`, `desktop-link-unconfirmed.png`, `desktop-link-not-connected.png` | Pass. Same messages; Try again sends the same again and succeeds; dead link's Sign in works |
| AC-007.7 Help on the sign-in page | Phone, touch | Open sign-in as a first-time user | `phone-signin-help.png`, `phone-landscape-signin.png` | Pass. "Forgot your password? Ask whoever runs this app for a reset link." sits above "New here?" always; landscape has no sideways scroll (0 px) |
| AC-007.7 Help on the sign-in page | Desktop, keyboard and mouse | Open sign-in as a first-time user | `desktop-signin-help.png` | Pass. The same help line sits above "New here?" |
| AC-007.8 Remove an account | This computer, command | `npm run remove-account -- <email>` and type the email | Command output: `Copy: preview`, `Account: <email>`, `Everything in this account will be gone for good.`, prompt, `Account removed.` | Pass. Names the copy and account, warns it is for good, needs the email typed; wrong/empty/closed/stopped input is covered by `remove-account.test.ts` |
| AC-007.8 Remove an account | Phone, touch | Account open on the phone; command removes it; tap More; sign up with the same email | `phone-removed-signin.png`, `phone-signup-again-empty.png` | Pass. At the next request the page shows Sign in; signing up again with the same email starts on Ready and Unsorted (0), with no old thought |
| AC-007.8 Remove an account | Desktop, keyboard and mouse | Same account open on the desktop; command removes it; click More | `desktop-removed-signin.png` | Pass. The next request shows Sign in; every account table was checked empty by `remove-account.test.ts`, and the other account is unchanged |
| Password managers fill and save | Phone, touch | Open Change password; inspect the form; type and submit | `phone-change-open.png`; report: hidden `username` input holds the email, boxes use `current-password` and `new-password` with Show | Pass for the form markup and typing. A real password manager on the owner's phone is still to try |
| Password managers fill and save | Desktop, keyboard and mouse | Inspect Change password and Choose a new password; paste into the new password box | `desktop-change-open.png`, `desktop-reset-link-other-account.png`; paste checked (`desktopPasteWorked: true`) | Pass. Hidden username input with the email, correct autocomplete attributes, and paste works. A real password manager's save/fill prompt is still to try |

Sideways phone (852 × 393): the change-password form, sign-in and choose-a-new-password pages have no sideways scroll (measured 0 pixels; `phone-landscape-change.png`, `phone-landscape-signin.png`, `phone-landscape-reset.png`).

## Still works

- The full check runs every browser test of 001 to 006 on all four set-ups and all rule and server tests: catching thoughts, sorting, Ready and ticks, lists, task page, projects, dates, weekly reset, Settings, accounts and shortcuts. All pass.
- By hand on the preview: sign up, change password, sign out and sign in with the new password, open the reset link on phone and desktop, save a new password, see Ready, catch a thought and see it saved, remove an account, see Sign in on both open devices, and sign up again with the same email to an empty Unsorted.
- Older tests changed only where this feature allowed: `tests/server/session-routes.test.ts` "an unknown session cookie reads as signed out and is not cleared" (the cookie test named in the design); `tests/server/every-route.test.ts` lists the three new routes; `tests/server/build-server.test.ts` adds `/test/password-link` and `/test/remove-account` to the test-only-route check; imports of `PasswordField` moved to `src/web/ui`. The test-only routes exist only in `tests/browser/server.ts`.

## Independent review

Models used: `antigravity` / `gemini-4-neon` (thought level high) and `opencode` / `opencode-go/glm-5.3-flash` (variant high), on the branch diff against `main`, the requirements, plan, design, architecture and ADR 0008. Both are needed because this feature touches sign-in and deleting data.

### Gemini 4 Neon

No blocking or costly defects. Five minor findings were confirmed and fixed, each with a failing test first:

| Finding | What was done |
|---|---|
| `minutesPaused` could report 16 minutes when a later try arrived during an earlier password check | Clamped to the 15-minute maximum in `tries.ts`; unit test "never reports more than 15 minutes when a later try arrived during an earlier check" |
| A second link opened while a save was on its way could have its stored secret cleared by the first answer | A stale save now ignores its answer when the secret or attempt changed; browser test "a second link opened while a save is on its way is not cleared by the first answer" |
| Reopening Change password kept the old status message, and the toggle could close the form while saving | `openForm()` clears the old message and the toggle is disabled while saving; browser test "reopening clears the old message, and Change password cannot close while saving" |
| Losing a same-browser Settings/link race left Settings with no message | A `signed_out` answer now shows the current-password message if the screen stays on Settings; browser test "if Settings loses to a reset link, it says the current password no longer works" |
| The 10th failed sign-in that lost a race to a password change answered 401 instead of paused | `sign-in.ts` checks `pausedNow` when the recheck finds the session was not started; server test "the 10th failed sign-in says paused even when a password change won the race" |

The remove-account test was also strengthened to link a Ready task to a place and a project and a reset item to a project, as Neon noted.

### GLM-5.3-Flash

No blocking defects. Findings confirmed and handled:

| Finding | What was done |
|---|---|
| Misleading `biome-ignore` comment around `usePasswordLink` | **Fixed.** The route imports it as `applyPasswordLink` locally and the comment is gone |
| A `signed_out` attempt still writes a counted try | Spec-conformant per the design (count first, check after); rows are tidied within the hour; accepted |
| The plan promised an AC-007.8 browser test that was missing | **Fixed.** Added `tests/browser/remove-account.spec.ts` on all four set-ups, with a test-only `/test/remove-account` route added to the product-404 check |
| Settings success message never cleared | Already fixed in response to Neon finding 3; test covers reopening |
| An unconfirmed save that actually committed shows the dead-link text on retry | Spec-conformant under AC-007.6: a used link is dead, and Sign in with the new password recovers; accepted as a known UX edge |
| `password-link.sh` hardcodes preview port 4310 | Matches the fixed preview ports in the architecture; accepted |
| Empty `APP_ORIGINS` would print a relative link | `readConfig` rejects empty `APP_ORIGINS`; theoretical; accepted |
| Code passes the hex string instead of SQL `encode(subject, 'hex')` to the advisory lock | Same bytes, same advisory lock space, same per-subject serialization; accepted as equivalent |

## For the owner to try

The preview is running this branch: https://prateek-ubuntu.tailbfa444.ts.net:10443

1. **Phone:** Sign in or sign up and look at the sign-in page. The reset help line is always above "New here?"; 10 wrong sign-ins pause sign-in for 15 minutes and say how long is left.
2. **Phone or desktop:** Settings → Change password. Try a wrong current password and a short new password; both stay beside their box and keep what you typed. Save a valid new one: the form closes, says "Password changed. Your other devices are signed out.", and the boxes are empty when reopened.
3. **Desktop:** Use Change password with the keyboard: focus starts in Current password and returns to Change password after Cancel or success; Cancel closes without saving.
4. **Phone or desktop:** On this computer run `npm run password-link -- <your preview email>`, open the printed link on your phone and desktop (opening doesn't use it up), and choose a new password. You land on Ready signed in, your tasks are still there, and opening the same link again says "This link no longer works. Ask whoever runs this app for a new one."
5. **Phone or desktop:** Run `npm run remove-account -- <a throwaway preview email>` on this computer and type the email. The open device shows sign-in at its next request; signing up with the same email starts empty. This cannot be undone.

## Not verified

- **A real phone, iOS Safari, and a real password manager's fill/save.** Device checks ran in Chromium at 393 × 852 with touch and at 852 × 393 sideways, not on the owner's handset. The hidden username input, autocomplete attributes and desktop paste were checked.
- **A real screen reader.** Wording, labels, `role="status"` and focus are checked by tests and markup, not by listening to one.
- **Exact clock edges and races by hand.** 59:59 and 1 hour, 14:59 and 15:00, 60 tries at once, two devices using one link, a Settings change racing a link, held sign-ins and held saves are covered by server and browser tests, not watched by hand.
- **The live copy.** The preview copy and its private link were used; the live copy arrives in feature 008. The command's https/preview/local choices and the warning are covered by `tests/server/commands.test.ts`.
- **Logs by hand.** They are checked by `tests/server/logs.test.ts`, including a 500 from each new route.
