# 001 Catch thoughts: plan

Status: Agreed

`Status:` is Draft or Agreed. Only the owner agrees a plan, and scripts/spec-gate.sh reads that line.

## Approach

The database, requests and browser rules are in the [design](design.md). In short:

1. **The database is the last line of defence.** Each request names one account, and PostgreSQL shows only that account's rows, even if our code forgets a filter.
2. **Each page says which account it was opened for.** The server refuses if the browser has since changed account. Tabs share one sign-in, so the cookie alone can't tell.
3. **Thoughts appear at once and are sent behind the scenes,** one at a time, each with an ID made on the device. Trying again can't make a second one.
4. **Sign-in is built from parts in Node,** with no new package.
5. **Server first, then screens,** so the privacy tests exist before anything uses them.

## Alternatives rejected

- **Trusting the cookie alone.** Simpler, but a thought typed in an old tab would be saved to whoever signed in last.
- **Waiting for the server before clearing the box.** Simpler, but breaks the 200 ms promise on a slow phone connection.
- **Remembering a "return to" address for sign-in.** Usual, but a crafted link could send people elsewhere. Showing sign-in in place needs no address.
- **A database function that creates the account.** It also works, but hides logic in SQL. Letting the accounts role add places, and never read them, is plainer.
- **A weaker cookie for tests.** Safari's engine drops our cookie without HTTPS. Tests use HTTPS instead, so they check what we ship.
- **Sending notes with the list.** 2,000 long notes every minute could be 20 MB. A note loads when opened.

## Data and API changes

Four new tables, no existing data. The SQL and its undo are in the [design](design.md#database), and the requests are [there too](design.md#requests).

**Going back:** run the "Undo" part as the owner role and delete the row for `0002_accounts_and_tasks.sql` from `kysely_migration`. That deletes every account and thought, so it's only for the preview and needs the owner's yes. Going back to older code without undoing is safe, because older code ignores these tables.

## Tasks

Each task is one small commit that leaves the check green. Write the test first.

- [x] 1. **Tables and the one door to them** (AC-001.4). `migrations/0002_accounts_and_tasks.sql`, `src/server/db/tables.ts`, `open-database.ts`, `connect.ts`, `main.ts`. Add a rule to `.dependency-cruiser.cjs`: only `server/db`, the migrate command and tests import `connect.ts`. Add a check to `tests/server/database-rules.ts`: the accounts role can't read a table the product role uses. Tests: `tests/server/account-separation.test.ts`, and a new broken case in `database-rules.test.ts`.
- [x] 2. **Own addresses, and browser tests over HTTPS** (AC-001.10). `src/server/config.ts`, `.env.example`, `scripts/dev.sh`, `src/server/http/own-address.ts`, `playwright.config.ts`, `tests/browser/server.ts`. The test server makes a throwaway certificate with `openssl` in the temporary folder. Set `ignoreHTTPSErrors` for the pages and the web server.
- [x] 3. **Shared rules** (AC-001.1, AC-001.6). `src/shared/text.ts` (count code points), `split-thought.ts`, `account-details.ts`, `default-places.ts`, `messages.ts`. Default places and colours come from R-004 and `screens.md`. `splitThought` uses `Intl.Segmenter`. fast-check proves no word is lost and every limit holds.
- [ ] 4. **Emails, passwords and sessions** (AC-001.1 to AC-001.3). `src/server/features/accounts/`, `features/places/`. Tests: `tests/server/accounts.test.ts` with a fixed clock.
- [ ] 5. **Safe errors and logs** (the rule on logs). `src/server/http/errors-and-logs.ts`. Test: collect every log line during a wrong body and a database failure that names an email, and look for anything private.
- [ ] 6. **Sign-up, sign-in, sign-out requests and the guard** (AC-001.1 to AC-001.3, AC-001.10, AC-001.12). `src/server/http/session-routes.ts`, `signed-in.ts`, `build-server.ts`, `main.ts` (clean-up). Extend the log test to sign-up, a used email and a wrong password.
- [ ] 7. **Thought requests** (AC-001.4, AC-001.5, AC-001.7). `src/server/features/tasks/`, `http/task-routes.ts`. Test: `tests/server/every-route.test.ts` collects routes with Fastify's `onRoute` and fails for any `/api` route that has neither a second-account try nor a place on a short public list. Extend the log test to words and notes.
- [ ] 8. **Sign-up and sign-in screens** (AC-001.1, AC-001.2). `src/web/data/request.ts`, `session.ts`, `src/web/features/accounts/`, `src/web/app/`, `src/web/ui/`. Replaces the placeholder and `tests/browser/foundation.spec.ts`. Keep its "lost connection" test, against the new screen. Let `tsconfig.web.json` check the types of web tests (tested: it works).
- [ ] 9. **The queue of unsent thoughts** (AC-001.7, AC-001.11). `src/web/data/unsaved-thoughts.ts` and its test beside it. No screen yet.
- [ ] 10. **The box and Unsorted** (AC-001.5 to AC-001.7). `src/web/features/tasks/`, and the menu with its count.
- [ ] 11. **Settings, sign-out and ended sessions** (AC-001.2, AC-001.11). `src/web/features/settings/`.
- [ ] 12. **Account changed in another tab** (AC-001.12, and Back in AC-001.2). `src/web/app/other-account.tsx`.
- [ ] 13. **Keeping up with the other device** (AC-001.8). The query settings in `src/web/app/main.tsx`, and the "may be out of date" line in `src/web/features/tasks/`.
- [ ] 14. **Shortcuts and their switch** (AC-001.9). `src/web/app/shortcuts.ts`, the shortcut list as a dialog and in Settings.
- [ ] 15. **Everything together** (AC-001.5, AC-001.9). `tests/browser/whole-journey.spec.ts` by touch, keyboard and mouse, with 2,000 thoughts. Update `CHANGELOG.md`.

## Test strategy

Browser tests run on all four set-ups in `playwright.config.ts`. "Phone" taps, "desktop" uses the keyboard, and AC-001.9 also uses the mouse. Every screen state gets `expectAccessible()`.

| Criterion | Rule tests | Server tests | Browser tests, phone and desktop |
|---|---|---|---|
| AC-001.1 | Email form, password length | Used email in other spellings, places and zone, two at once, a failure halfway leaves nothing | Sign up, wrong entries, used email, double press |
| AC-001.2 | | Same answer and hasher calls, old session ended, others kept | In, out, deep link, Back, sign-out with no connection |
| AC-001.3 | | Day 29, day 30, hourly note, cookie sent again, clean-up | Still signed in after the browser closes |
| AC-001.4 | | Every route from a second account, and the database roles directly | |
| AC-001.5 | | Order | Add, focus, count, blank, finishing a Japanese word, 200 ms with 2,000 |
| AC-001.6 | Lines, 500 and 501, emoji at the cut, note limit | Limits refused | Paste, open the note, too long |
| AC-001.7 | Queue order, failure, retry, timeout | Same ID twice, also at the same moment | Cut connection, try again, double Enter, both screens |
| AC-001.8 | | | Two browsers, 60 seconds with Playwright's clock, failed check |
| AC-001.9 | Shortcuts ignored while typing | | Whole journey three ways at 360 and 1280 pixels |
| AC-001.10 | | Address list, headers, 127.0.0.1 only | |
| AC-001.11 | Same account resumes, another empties | | Both choices, ended session, two accounts |
| AC-001.12 | | 409 on every guarded route, sign-out included | Two tabs, "Continue", back to the first account |

Only a person can check: a real iPhone's keyboard and Safari, the 1-second load on the owner's phone, and the other apps' links before and after. Those are in [validation](validation.md).

## Risks and stop points

| Risk | What we do |
|---|---|
| A mistake in sign-in or separation | Tests from task 1 on, then an independent review before the merge |
| Many password checks at once use memory, about 128 MB each | Node runs at most four together. The limit on tries comes in 007, before real use |
| The shared preview database keeps a half-built table | Don't start the preview before task 8. After that, change tables only with a new numbered migration |

Stop and ask when:

- a privacy test fails for a reason you can't explain, or passing it seems to need a wider database permission than the design gives
- the sign-in cookie, address check or account header seems to need loosening, in tests too
- the design's SQL has to change
- you want a new package
- anything would touch another app's link, port, container or cookie. Never call `tailscale` yourself
- the spec doesn't say what a person should see
