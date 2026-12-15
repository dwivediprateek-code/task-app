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
