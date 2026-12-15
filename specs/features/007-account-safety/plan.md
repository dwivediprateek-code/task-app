# 007 Account safety: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests, wording and browser rules are in the [design](design.md). In short:

1. **Count first, check after.** Each try is written down before its password is checked, so guesses sent at the same moment can't get past the limit of 10.
2. **One row decides who wins.** Signing in, changing the password, using a link and removing an account lock the same row, so an old password never leaves a session behind.
3. **The running app can't make a link or remove an account.** Only the commands can, with the database's owner role.
4. **The link's secret stays in the browser.** It sits after the `#`, which browsers don't send, and leaves the address bar at once.
5. **No new packages.** It extends our own sign-in (ADR 0005).

## Alternatives rejected

- **Counting tries in memory.** Simpler, but a restart would end a pause, and 008 restarts the app by itself.
- **Counting only after a wrong password.** A hundred guesses sent together would all be checked before any was counted.
- **Saving "paused until" on the account.** An email without an account has no row, so the pause would show which emails have one.
- **A signed link with nothing saved.** It couldn't work only once, or be cancelled by a newer one.
- **The secret as an ordinary part of the address.** It would reach logs and the browser's history.
- **A new session for this device after a change.** It would sign out a request already on its way, and could lose the answer.
- **Letting the app itself delete accounts.** Not needed until removal inside the app (D-029), and a mistake there could remove everyone.

## Data and API changes

`migrations/0008_account_safety.sql` adds two tables and lets the accounts role change a password. Existing rows aren't altered, and everyone stays signed in. Going back: run its Undo part as the owner role and remove the `0008` migration row. That loses only unused links and recent tries. Changed passwords stay changed.

Three new routes, and a new answer when signing in. They are in the [design](design.md#requests-httppassword-routests).

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [ ] 1. **The tables** (non-functional). The migration exactly as in the design, and `db/tables.ts`. Tests in `database-rules.test.ts`: what each role can and can't do, and the test that drops every table drops these too.
- [ ] 2. **Counting tries** (AC-007.3). `accounts/tries.ts`. Tests in a new `tests/server/password-tries.test.ts`: 9 and 10 tries, 10 spread over just under and exactly 15 minutes, 14:59 and 15:00 after the last, minutes rounded up, 60 at once, two spellings of one email, another email untouched.
- [ ] 3. **Signing in pauses** (AC-007.3). `sign-in.ts`, `session-routes.ts`. Tests in `accounts.test.ts` and `session-routes.test.ts`: the 10th wrong answer, the right password refused, tries during a pause don't extend it, a right one clears the count, an unknown email gives the same answers after the same password work, a badly formed one is never stored, signed-in people and sign-up unaffected, a new server still pauses.
- [ ] 4. **Changing the password** (AC-007.1, AC-007.2). `set-password.ts`, `change-password.ts`, `sessions.ts`, `password-routes.ts`, `build-server.ts` for `hasher`, `every-route.test.ts`. Tests in a new `tests/server/password-routes.test.ts`: this session stays and others end, wrong current, wrong length isn't a try, its own pause, the same password again, two changes at once, signing out in another tab during a change, a second account, and a sign-in held open during a change leaves no session. Hold it with a `hasher` that waits.
- [ ] 5. **Reset links** (AC-007.5, AC-007.6). `password-links.ts`, the two routes, `every-route.test.ts`. Tests: each dead cause gives the same answer and changes nothing, 59:59 and exactly 1 hour, checking and a wrong length don't use it up, two at once, a change in Settings at the same moment, a sign-in held open, both pauses end, every older session ends, signed in to another account, only a hash is stored.
- [ ] 6. **The link command** (AC-007.4). `commands/password-link.ts`, `scripts/password-link.sh`, `show` in `preview-link.sh`, `package.json`. Tests in a new `tests/server/commands.test.ts` run the real command against a test database: output, the https address chosen, the preview's link never used by the live copy, the local one with its warning, unknown email, no email, a second link ends the first.
- [ ] 7. **The remove command** (AC-007.8). `remove-account.ts`, its command, `package.json`. Tests: two full accounts with something in every table, and the other is the same before and after. Read the list of tables with an `account_id` from the database, so a table added later can't be missed. Wrong email typed, empty, input closed, unknown email, tries gone, an open session gets 401, a sign-in held open, signing up again starts empty.
- [ ] 8. **Tidying and logs** (non-functional). `main.ts`. Tests: old tries and links go and fresh ones stay. `logs.test.ts`: no password, secret or email from any new route, including a 500.
- [ ] 9. **The sign-in page** (AC-007.3, AC-007.7). Move `PasswordField`, `messages.ts`, `request.ts`, `sign-in.tsx`. Browser tests in `accounts.spec.ts`: the help line, the pause message, what was typed is kept.
- [ ] 10. **Change password in Settings** (AC-007.1, AC-007.2). `data/password.ts`, `settings/change-password.tsx`, `settings.tsx`. Browser tests in a new `change-password.spec.ts`: success with a second browser signed out, its unsaved thought saved after signing in, each message, a double press, no answer, the pause, focus and Cancel.
- [ ] 11. **Choose a new password** (AC-007.5, AC-007.6). `features/accounts/new-password.tsx`, `data/password.ts`, `main.tsx`, `app.tsx`. A test-only `/test/password-link` route in `tests/browser/server.ts`, added to the check that the product has no `/test` routes. Browser tests in a new `new-password.spec.ts`: from signed out to Ready, the secret gone from the address and from every request's address, a reload, a second link in the same tab, the secret gone after leaving the page, a late answer about the old session, a double press, wrong length, a dead link, not connected, no answer.
- [ ] 12. **Tabs already open** (AC-007.5). `session-routes.ts` stops clearing the cookie on a check, `session.ts`, `app.tsx`. Browser tests: a tab on another account shows AC-001.12's screen, and a tab on the same account carries on and saves a thought whose save was held during the swap.
- [ ] 13. **Everything together.** Extend `whole-journey.spec.ts`: change the password, forget it, get back in by link, tasks still there. Update `CHANGELOG.md`, `specs/architecture.md` (Sign-in, the roles in "How accounts are kept apart", clean-up), `docs/PREVIEW.md` and the Commands list in `AGENTS.md` with the two commands.

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard and mouse. Every new screen state gets `expectAccessible()`.

For a few hours after local midnight, eight older date tests fail (risk 14). Run `TZ=UTC bash scripts/check.sh` then, and don't change those tests here.

| Criterion | Server tests | Browser tests, phone and desktop |
|---|---|---|
| AC-007.1 | Sessions kept and ended, held sign-in | Success, second browser signed out |
| AC-007.2 | Wrong, length, own pause, two at once | Each message, double press, no answer |
| AC-007.3 | Edges, 60 at once, unknown email, restart | Pause message |
| AC-007.4 | The real command | None: no screen |
| AC-007.5 | Sessions, pauses, races, other account | To Ready, reload, second link, open tabs |
| AC-007.6 | Every cause, two at once | Dead link, no answer, sign-in offered |
| AC-007.7 | None: wording only | Always shown |
| AC-007.8 | The real command, every table | A device still open shows sign-in |

## Risks and stop points

| Risk | What we do |
|---|---|
| We write our own security and get it wrong (risk 4) | Small parts, each race tested by holding one side open, and two independent reviews, Gemini and GLM, before the owner is asked to merge |
| Someone locks the owner out on purpose | Accepted in R-001. Signed-in devices carry on, and a reset link ends the pause |
| The remove command is run on the wrong account or copy | It names both, and needs the email typed. It can't be undone |
| An agent runs the link command, so the link shows in a chat | It works once and dies within an hour. Never paste it into a file or a commit |
| `fix/weekly-reset-review` merges first and touches the same files | Start from the newest main. Use the next migration number if `0008` is taken |

Stop and ask when:

- the design's SQL, permissions or order of locks have to change
- an older test has to change, except the table list named in task 1, the cookie test named in the design, the route lists, and imports of `PasswordField`
- a race test fails only sometimes. Don't retry it or add a wait
- you want a new package
- you would run the remove command on anything but a `test_` database or an account you made
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
