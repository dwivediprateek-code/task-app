# 001 Catch thoughts: design

The parts every task in the [plan](plan.md) shares. Read it before the first task.

## Database

`migrations/0002_accounts_and_tasks.sql`. This exact SQL was run on 2026-12-13 against PostgreSQL 18.7, then undone. `brokenPrivacyRules` found nothing, and every cross-account try failed.

```sql
create table accounts (
  id uuid primary key,
  email text not null,
  email_key text not null unique,
  password_hash text not null,
  time_zone text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table sessions (
  id uuid primary key,
  account_id uuid not null references accounts on delete cascade,
  token_hash bytea not null unique,
  last_used_at timestamptz not null,
  created_at timestamptz not null
);
create index on sessions (account_id);
create index on sessions (last_used_at);

create table places (
  id uuid primary key,
  account_id uuid not null references accounts on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  colour text not null,
  position int not null,
  is_anywhere boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (account_id, id)
);

create table tasks (
  id uuid primary key,
  account_id uuid not null references accounts on delete cascade,
  words text not null check (char_length(words) between 1 and 500),
  note text not null default '' check (char_length(note) <= 10000),
  state text not null check (state in ('unsorted', 'ready', 'with_others', 'later', 'done', 'trashed')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (account_id, id)
);
create index on tasks (account_id, state, created_at desc, id desc);

-- The account named for this request, or null. An unset value reads as '' once a connection is reused.
create function current_account() returns uuid language sql stable
  as $$ select nullif(current_setting('app.account_id', true), '')::uuid $$;

alter table places enable row level security;
alter table tasks enable row level security;
create policy own_account on places to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
create policy own_account on tasks to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
-- Signing up saves the account and its places in one transaction. Insert only, never read.
create policy sign_up on places for insert to taskapp_accounts
  with check (account_id = current_account());

grant select, insert on accounts to taskapp_accounts;
grant select, insert, update, delete on sessions to taskapp_accounts;
grant insert on places to taskapp_accounts;
grant select on places to taskapp_product;
grant select, insert on tasks to taskapp_product;

-- Undo
drop table tasks, places, sessions, accounts;
drop function current_account();
```

- **Moments** come from the server's clock in code (`now()` passed in), never from the database, so tests can fix the time.
- **Adding twice:** `insert … on conflict (id) do nothing`, then `select` by ID in the same transaction. Tested: a repeat finds the first one. Another account's ID inserts nothing and finds nothing, which becomes "not found".
- Other columns in the [data model](../../product/data-model.md) arrive with the feature that uses them.

## Server

| File | Job |
|---|---|
| `db/tables.ts` | Kysely types: `AccountsTables` (accounts, sessions, places) and `ProductTables` (places, tasks). `Tables` is both, for migrations and tests |
| `db/open-database.ts` | `openDatabase(config)` returns `{ accounts, withAccount, isUp, close }`. The product connection never leaves this file |
| `features/accounts/` | `email-key.ts`, `passwords.ts`, `sign-up.ts`, `sign-in.ts`, `sessions.ts`, `index.ts` |
| `features/places/index.ts` | `addDefaultPlaces(transaction, accountId, now)`, called by sign-up inside its transaction |
| `features/tasks/` | `catch-thought.ts`, `list-unsorted.ts`, `get-task.ts`, `index.ts` |
| `http/` | `build-server.ts`, `own-address.ts`, `signed-in.ts`, `session-routes.ts`, `task-routes.ts`, `errors-and-logs.ts` |

`buildServer` takes `{ database, config, now, passwordCost, https }`. Only tests pass the last three.

- **Email key:** `email.trim().normalize("NFKC").toLowerCase()`, in `email-key.ts` only ([ADR 0008](../../../docs/adr/0008-matching-emails-and-passwords.md)). Check the form (one @, text on both sides, no spaces, 254 at most) on the NFKC text, because NFKC can create an @ or a space.
- **Password:** `normalize("NFKC")`, then count code points with `[...text].length`, then scrypt with N 2^17, r 8, p 1, a 16-byte salt, 32 bytes out and `maxmem` 256 MB. Took 266 ms here. Stored as `scrypt$17$8$1$salt$hash`, and checked with the settings in the stored text. Compare with `timingSafeEqual`.
- **Unknown email:** check the password against a fixed made-up hash with today's settings, then give the same answer. The hasher is passed in, so a test can count its calls.
- **Session:** 32 random bytes. The cookie holds them, the database only their SHA-256. Valid while `last_used_at` is under 30 days old. When it's over an hour old, update it and send the cookie again.
- **Cookie:** `__Host-taskapp-${APP_COPY}`, with `Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000`.
- **Sign-up and sign-in** delete the session in the request's cookie, in the same transaction that makes the new one. Sign-up names the new account with `set_config('app.account_id', …, true)` before adding its places.
- **Time zone:** accept it if `Intl.DateTimeFormat` does and it doesn't start with + or -, otherwise "UTC". Tested: Node accepts "+05:30", so the second check is needed.
- **Clean-up:** `main.ts` deletes old sessions at start and every hour.
- **Own addresses:** a new setting `APP_ORIGINS`, separated by commas, with `http://127.0.0.1:4310` when missing. Every entry must equal its own `new URL(entry).origin`. Every request except GET and HEAD needs an `Origin` header exactly in that list. `scripts/dev.sh` sets it to the link and the local address. Tested: Vite passes the header on unchanged.
- **Logs:** route pattern, status, time taken and record ID. A database error's `detail` can hold an email (tested), so log only its name, code and constraint. Turn off Fastify's own request and error logging where it shows more.
- **Screens:** any other GET outside `/api` sends `index.html` with `Cache-Control: no-cache`. Everything under `/api` sends `no-store`.

## Requests

| Route | Sends | Answers |
|---|---|---|
| `GET /api/health` | | As now |
| `GET /api/session` | | 200 `{ account: { id, email } or null }` |
| `POST /api/accounts` | email, password, timeZone | 201 account. 409 `email_used`. 422 `invalid` with fields |
| `POST /api/session` | email, password | 200 account. 401 `wrong_details` |
| `DELETE /api/session` * | | 204 |
| `GET /api/tasks?state=unsorted` * | | 200 `[{ id, words, hasNote }]`, newest received first, then by ID |
| `GET /api/tasks/:id` * | | 200 with the note. 404 `not_found` |
| `POST /api/tasks` * | id (UUIDv7), words, note | 201, or 200 for a repeat. 404 `not_found` for another account's ID. 422 `invalid` |

Routes marked * are registered inside one guarded part of the server. They need the cookie and a header `Taskapp-Account` with the account this page was opened for. In order:

1. Wrong or missing address on a change: 403 `wrong_address`. This applies to every route, guarded or not.
2. No valid session: 401 `signed_out`.
3. A session for another account, or no header: 409 `other_account`, and nothing is done.

That header is what makes AC-001.12 safe, because tabs share one cookie. A malformed task ID in the address also gives 404.

## Browser

| File | Job |
|---|---|
| `data/request.ts` | The only `fetch`. Adds the header, gives up after 10 seconds, checks answers with Zod, returns typed results |
| `data/session.ts` | Who this page is for: `checking`, `unreachable`, `signed-out`, `signed-in` or `other-account` |
| `data/unsaved-thoughts.ts` | Unsent thoughts and the half-typed box, in memory. No DOM, with `send` and the clock passed in |
| `features/accounts/`, `features/tasks/`, `features/settings/` | Screens |
| `app/` | Addresses, menu, shortcuts, and choosing a screen from the session state |

- **Sign-in shows in place.** Signed out at `/settings`, the sign-in form shows at `/settings`, and Settings appears after. So there is no "return to" address to abuse. `/sign-in` and `/sign-up` go to `/unsorted` once signed in.
- **One at a time.** The queue sends in order. A failure marks that thought "Not saved" and moves on to the next.
- **On 401,** the session becomes `signed-out` but remembers the account, the queue pauses and nothing is lost. Signing in to the same account resumes it. Another account empties it. Ignore answers to requests made before the latest sign-in.
- **On 409 `other_account`,** hide everything. "Continue" empties the queue and asks `/api/session` again. If a later check matches the first account, carry on as before.
- **No doubles on screen:** when a saved thought or a fresh list contains a queued ID, drop it from the queue. Cancel a list request in progress before adding a saved thought to the list.
- **Where an unsent thought shows:** while sending, at the top of Unsorted. Once "Not saved", only in the strip under the box, on both screens. The count includes both.
- **Keeping up:** TanStack Query with the account in every key, `refetchInterval` 60 seconds, none in the background, `networkMode: "always"`, no automatic retries. Also refetch on window focus and on `pageshow` from the browser's memory.
- **The box** is a `textarea`, 16 pixels or larger so iPhones don't zoom, at the top so the phone keyboard can't cover it, with `enterkeyhint="send"`. Enter adds, Shift with Enter starts a new line. Ignore Enter while `isComposing` or when `keyCode` is 229, which Safari sends.
- **The shortcut switch** is in `localStorage` as `taskapp-shortcuts`. If that can't be read, shortcuts are on.
