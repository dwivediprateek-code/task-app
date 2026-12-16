# 007 Account safety: design

The parts every task in the [plan](plan.md) shares. Read it before the first task. It builds on the sign-in from [001](../001-catch-thoughts/requirements.md) and ADR 0005.

## The idea

**Count first, check after.** A try is written down before its password is checked, and removed if the password was right. So tries sent at the same moment can't slip past the limit.

**One row decides who wins.** Signing in, changing the password, using a link and removing an account all lock the account's row. Whichever comes second sees what the first did.

**The app can't do what only the owner may.** The running server has no permission to make a reset link, change an email or remove an account. The commands use the owner role, like `migrate.ts`.

## Database

`migrations/0008_account_safety.sql`. If `0008` is taken when the build starts, use the next number. This exact SQL, and its Undo, was run against the preview's PostgreSQL on 2026-12-15, in a throwaway database. 60 tries at once wrote down exactly 10. The accounts role was refused when it tried to change an email, make a link or delete an account, and the product role could read neither table. A sign-in that waited for a password change saw the new password, and a change that waited for a sign-in ended its session. Deleting an account with 2,000 tasks took 25 ms, emptied every table of it, and left the other account whole.

```sql
-- Reset links, and counting failed tries so guessing a password pauses (R-001, D-087).
-- Only adds tables and one permission. Every account, password and session stays as it is.
create table password_links (
  -- One for each account, so a newer link replaces the older one.
  account_id uuid primary key references accounts on delete cascade,
  -- Only the SHA-256 of the link's secret, never the secret itself.
  secret_hash bytea not null unique check (octet_length(secret_hash) = 32),
  expires_at timestamptz not null
);

create table failed_tries (
  id bigint generated always as identity primary key,
  -- A SHA-256 of what was tried: signing in to one email, or changing one account's password.
  -- Not linked to an account, because an email without one is counted the same way.
  subject bytea not null check (octet_length(subject) = 32),
  tried_at timestamptz not null
);
create index failed_tries_by_subject on failed_tries (subject, tried_at desc);
create index failed_tries_by_age on failed_tries (tried_at);

-- The running app can change a password, but never an email, and can't remove an account.
grant update (password_hash, updated_at) on accounts to taskapp_accounts;
-- It can check and use up a link, but only the command, as the owner role, can make one.
grant select, delete on password_links to taskapp_accounts;
grant select, insert, delete on failed_tries to taskapp_accounts;

-- Undo
drop table failed_tries, password_links;
revoke update (password_hash, updated_at) on accounts from taskapp_accounts;
```

Both belong in `AccountsTables`. `failed_tries.id` is `GeneratedAlways<string>` from Kysely, because the database makes it. Neither table is product data, so neither has a per-account rule, like `accounts` and `sessions`. The product role gets nothing. In `database-rules.test.ts`, the test that drops every table must drop these two first.

## Counting tries: `accounts/tries.ts`

```ts
export const triesAllowed = 10;
export const pauseMs = 15 * 60 * 1000;

const subject = (text: string) => createHash("sha256").update(text).digest();
export const signInSubject = (email: string) => subject(`sign_in:${emailKey(email)}`);
export const changeSubject = (accountId: string) => subject(`change_password:${accountId}`);

/** Newest first, 10 at most. The minutes left, rounded up, or 0 when not paused. */
export function minutesPaused(tries: readonly Date[], now: Date): number;
```

- **Paused** when there are 10 tries, the newest and the 10th newest are less than 15 minutes apart, and `now` is less than 15 minutes after the newest. Nothing else is stored. When the pause ends, all ten are too old to count, so the count starts from none by itself.
- **`reserveTry(accounts, { subject, now })`** in one short transaction: take `pg_advisory_xact_lock(hashtextextended(encode(subject, 'hex'), 7))`, read the 10 newest, and either answer `{ ok: false, minutes }` and write nothing, or insert a row and answer `{ ok: true }`. Never check a password inside this transaction.
- **`pausedNow(accounts, { subject, now })`** reads the minutes without writing. Ask it after a wrong password, so the 10th wrong answer already says it's paused.
- **`forgetTries(db, subjects)`** deletes their rows.
- **`deleteOldTries(db, now)`** deletes rows over 1 hour old. `main.ts` runs it, and the same for links past `expires_at`, beside `deleteExpiredSessions` at start and every hour.

## Signing in: `accounts/sign-in.ts`

1. If the email isn't well formed (`isWellFormedEmail`), do the fake password work and answer `wrong_details`. It's never counted, so a password typed in the email box is never stored.
2. `reserveTry`. If paused, answer `{ ok: false, code: "paused", minutes }` before looking for the account.
3. Find the account and check the password outside any transaction, with the fake hash if there's no account, as now.
4. Wrong: `pausedNow`, then `paused` or `wrong_details`. An unknown email takes exactly the same steps.
5. Right: one transaction. `select password_hash ... for share` on the account's row. If the row is gone, or the hash isn't the one just checked, answer `wrong_details` and start no session. Otherwise `forgetTries` and `startSession`.

## Setting a password

`accounts/set-password.ts` is used by both ways. It runs inside a transaction that already holds the account's row `for update`: save the hash and `updated_at`, delete the account's sessions except one it's told to keep, and delete the account's reset link. Make the new hash before the transaction, because it's slow on purpose.

**`accounts/change-password.ts`**, for Settings:

1. Check the new password's length. Wrong length answers at once and isn't a try.
2. `reserveTry` with `changeSubject`. Check the current password. Wrong: `paused` or `wrong_password`. No such account any more: `signed_out`.
3. Hash the new password. Then, in one transaction, lock the row. If the account or this browser's session is gone, because another tab signed out meanwhile, answer `signed_out` and change nothing. If the stored hash isn't the one just checked, answer `wrong_password`. Otherwise set the password, keep this browser's session, and forget the change tries only.

This browser keeps its session and cookie. A new one would sign out a request that is already on its way.

**`accounts/password-links.ts`**, for reset links:

- **`makePasswordLink(owner, { email, now })`** runs in one transaction. It finds the account by `emailKey` and locks its row `for update`, makes 32 random bytes as `base64url`, and saves only their SHA-256 with `expires_at = now + 1 hour`, replacing any earlier one with `on conflict (account_id) do update`. It answers the stored email, the secret and the time, or `no_account`.
- **`checkPasswordLink(accounts, { secret, now })`** answers the account's email or `link_ended`. It changes nothing. A link works while `now < expires_at`.
- **`usePasswordLink`** first checks the link, so a dead one never costs password work. Then it checks the length and hashes. Then one transaction: lock the account's row `for update`, delete the link by its hash where it hasn't expired, and stop with `link_ended` if the account is gone or no link was deleted. Set the password and end every session of the account. Forget the sign-in and the change tries, then `startSession` with this browser's old token.

Always lock the account's row before touching its link, sessions or tries, so two requests can't block each other.

**`accounts/remove-account.ts`**: `removeAccount(owner, { accountId, emailKey })` in one transaction deletes the account first, then both kinds of tries, and only if an account was deleted. Every other table goes with it through its link to `accounts`.

**Never signing out by accident.** `GET /api/session` stops clearing the cookie when it finds no session. Otherwise a check already on its way from another tab could wipe the new cookie this browser was just given. A dead cookie does nothing, and the next sign-in replaces it. Only signing out clears it. The 001 test "an unknown session cookie is cleared" changes to expect no `set-cookie`.

`buildServer` gains a test-only `hasher`, passed to both groups of routes, so a test can hold a sign-in open.

## Requests: `http/password-routes.ts`

| Route | Body | Answers |
|---|---|---|
| `POST /api/session` (exists) | as now | New: 429 `{ code: "paused", minutes }` |
| `POST /api/password`, with `requiresSignIn` | `{ currentPassword, newPassword }` | 204. 422 `{ code: "invalid", fields: { newPassword: "too_short" \| "too_long" } }` or `fields: { currentPassword: "wrong" }`. 401 `signed_out`. 429 as above |
| `POST /api/password-links/check` | `{ secret }` | 200 `{ email }`, 410 `{ code: "link_ended" }` |
| `POST /api/password-links/use` | `{ secret, newPassword }` | 200 `{ account }` and the cookie. 422 for `newPassword`, 410 |

- The secret is only ever in a body, never in an address, so no log, proxy or history can hold it. Cap it at 200 characters. A body of the wrong shape on a link route answers 410.
- `POST /api/password` joins the routes tried from a second account in `every-route.test.ts`. The two link routes join the public list.

## Commands

| Command | Runs | Prints |
|---|---|---|
| `npm run password-link -- name@example.com` | `scripts/password-link.sh`, then `src/server/commands/password-link.ts` | Copy of the app, email, link, the time it stops |
| `npm run remove-account -- name@example.com` | `src/server/commands/remove-account.ts` | Copy of the app, email, "Everything in this account will be gone for good.", then asks for the email |

- **The link's address** is the first `https` address in `APP_ORIGINS`. For the preview copy only, it's otherwise `PREVIEW_LINK`. Failing both, it's the first address, with "Opens only on this computer, because the private link is off." The link is `<address>/new-password#<secret>`.
- `.env` doesn't know the preview's private link, so `scripts/password-link.sh` puts it in `PREVIEW_LINK`, or leaves that empty. It never sets `APP_ORIGINS`, which would give the live copy a preview link. It must not create a link either. Add `show <local-port>` to `preview-link.sh`: it prints the existing link, or exits 1.
- Confirm with `node:readline/promises`. If the input is closed, its question never answers (tried on Node 22.23.3), so race it against the interface's `close` event, which counts as an empty answer. Close the interface and the database in `finally`. Compare `emailKey(typed)` with the account's. Anything else, an empty line or the end of the input prints "Nothing was removed." and exits 1.
- No email given, an unknown email, or no database: one plain sentence and exit 1, never a stack trace.
- Commands stay thin. Everything worth testing is in `features/accounts`.

## In the browser

- **`PasswordField` moves** from `features/accounts` to `web/ui`, because Settings needs it and screens can't reach into each other.
- **`request.ts`** passes on `minutes` from an error answer.
- **`data/password.ts`** holds the three requests and the link's secret. `takeLinkSecret()`: if the path is `/new-password` and there's a `#`, save what follows it in `sessionStorage` (in memory if that throws), replacing any older secret even if it's empty. Then `history.replaceState(history.state, "", "/new-password")`, which keeps the router's own state. `main.tsx` calls it before making the router.
- The secret stays in that tab's `sessionStorage`, so a reload works. Remove it once the password is set, or the server says `link_ended`, or `app.tsx` shows any other path, so the next person at this tab can't use it. Don't remove it when the page unmounts, because React's strict mode unmounts once at the start.
- Opening a second link in the same tab only changes the part after `#`, and doesn't reload. So the page listens for `hashchange`, takes the new secret and checks again.
- **`app.tsx` shows `/new-password` before** "checking", "unreachable" and "other account", because the link works whoever is signed in. It has no `AppLayout`, so no catch box.
- After success the page calls `onDone(account)`, a prop from `app.tsx`, because screens can't import from `app`. There: `unsaved.resumeFor(account.id)`. If this page was for another account, forget everything else exactly as `onContinue` does, through one function shared inside `app.tsx`. Then `becomeAccount` and go to `/ready`, replacing the address.
- **`useSignedIn` first cancels any `["session"]` request on its way.** This page shows before the first check has answered, and a late "signed out" would replace the new account. Tried with the installed version.
- **Another tab on the same account** may have had a save refused while the sessions swapped, which pauses its unsaved thoughts. `useSession` also gives `checkedAt` (`dataUpdatedAt`). `app.tsx` keeps the last one in a `useRef`, as it does for `shownDay`. Only when `checkedAt` has changed, and the page is signed in and the queue paused, it calls `unsaved.resumeFor`. Never react to the pause itself: that would send again before the check answers, in a loop.
- **Both forms send once.** Guard with a `useRef(false)` as well as the `sending` state, because two presses can come before React draws again.
- Each form has a hidden `<input autoComplete="username" readOnly hidden>` holding the email, so password managers know the account. Current password uses `current-password`, new ones `new-password`.

| Screen | Behaviour |
|---|---|
| Settings | "Change password" is a button under the email with `aria-expanded`. It opens the form, with "Save password" and "Cancel". Success closes it, puts focus back on the button and shows the message in a `role="status"` line that is always on the page |
| Sign in | The help line sits above "New here?", always |
| Choose a new password | "For name@example.com", one box, "Save password". Can't reach the server on opening: "Not connected" and "Try again". After an unconfirmed save: the message, "Try again", which sends the same again, and "Sign in". What was typed stays. A dead link: the message and "Sign in" |

## Words, all in `shared/messages.ts`

| Name | Text |
|---|---|
| `signInPaused(n)` | Too many tries for this email. Try again in 15 minutes. |
| `changePaused(n)` | Too many tries. Try again in 15 minutes. |
| `passwordHelp` | Forgot your password? Ask whoever runs this app for a reset link. |
| `passwordChanged` | Password changed. Your other devices are signed out. |
| `currentPasswordWrong` | That isn't your current password. |
| `changeUnconfirmed` | Couldn't confirm the change. Your password may already have changed, so try the new one as your current password. |
| `linkEnded` | This link no longer works. Ask whoever runs this app for a new one. |
| `linkUnconfirmed` | Couldn't confirm it. Your new password may already be set. |

With 1 minute left, say "1 minute". "Unconfirmed" is for `request.ts`'s codes `unreachable`, `error` and `unexpected`: no answer, or one the browser can't read. Any other failure is `somethingWrong`.
