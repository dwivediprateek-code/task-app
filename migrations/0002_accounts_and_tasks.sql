-- Accounts, sessions, places and tasks, with the database itself keeping accounts apart (R-002).
-- The exact SQL was run against PostgreSQL 18.7 on 2026-12-13 before this file was written.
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
