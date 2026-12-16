-- Changing places (R-004), the time zone (R-009) and the reset day (R-010).
-- Only adds rules, rights and one table. Every place saved so far is one of the five defaults,
-- which already meets each rule.
alter table places
  add constraint place_colour_is_known
    check (colour in ('blue', 'green', 'yellow', 'coral', 'lilac', 'pink', 'aqua', 'sand')),
  add constraint place_name_is_trimmed check (name !~ '^\s' and name !~ '\s$'),
  add constraint anywhere_keeps_its_name check (not is_anywhere or name = 'Anywhere'),
  -- Deferrable, so one statement can swap two colours or renumber every position.
  add constraint place_colour_once unique (account_id, colour) deferrable initially immediate,
  add constraint place_position_once unique (account_id, position) deferrable initially immediate;
create unique index place_name_once on places (account_id, lower(name));
create unique index place_one_anywhere on places (account_id) where is_anywhere;

grant insert, delete on places to taskapp_product;
grant update (name, colour, position, updated_at) on places to taskapp_product;
-- Restrictive, so they narrow own_account: the product never adds or removes an Anywhere.
-- Removing an account still removes its Anywhere, because cascades skip these rules.
create policy no_new_anywhere on places as restrictive for insert to taskapp_product
  with check (not is_anywhere);
create policy anywhere_stays on places as restrictive for delete to taskapp_product
  using (not is_anywhere);

-- R-009: the account's own time zone, changed in Settings. Never the email or password.
grant update (time_zone, updated_at) on accounts to taskapp_accounts;

create table reset_day_changes (
  account_id uuid not null references accounts on delete cascade,
  -- The first day of the first week on the new day.
  starts_on date not null,
  -- 1 is Monday and 7 is Sunday, as Temporal counts.
  day smallint not null check (day between 1 and 7),
  -- The first day of the week that runs until starts_on.
  stretched_from date not null,
  created_at timestamptz not null,
  primary key (account_id, starts_on),
  constraint reset_day_change_starts_on_its_day check (extract(isodow from starts_on) = day),
  constraint reset_day_change_week_length
    check (starts_on > stretched_from and starts_on - stretched_from <= 13)
);
alter table reset_day_changes enable row level security;
create policy own_account on reset_day_changes to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
grant select, insert, delete on reset_day_changes to taskapp_product;

-- Undo
drop table reset_day_changes;
revoke update (time_zone, updated_at) on accounts from taskapp_accounts;
drop policy anywhere_stays on places;
drop policy no_new_anywhere on places;
revoke update (name, colour, position, updated_at) on places from taskapp_product;
revoke insert, delete on places from taskapp_product;
drop index place_one_anywhere;
drop index place_name_once;
alter table places
  drop constraint place_position_once, drop constraint place_colour_once,
  drop constraint anywhere_keeps_its_name, drop constraint place_name_is_trimmed,
  drop constraint place_colour_is_known;
