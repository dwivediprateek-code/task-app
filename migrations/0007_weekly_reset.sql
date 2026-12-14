-- The weekly reset (R-010): resets, the items fixed for steps 4 and 5, and the weeks that count.
-- Only adds columns and tables. Every task and project already saved stays as it is, never looked at.
alter table tasks add column last_looked_at timestamptz;
alter table projects add column last_looked_at timestamptz;
grant update (last_looked_at) on tasks to taskapp_product;
grant update (last_looked_at) on projects to taskapp_product;

create table resets (
  id uuid primary key,
  account_id uuid not null references accounts on delete cascade,
  started_at timestamptz not null,
  -- One result for each step, in order. The current step is the first that is still to_do.
  results text[] not null default '{to_do,to_do,to_do,to_do,to_do}',
  finished_at timestamptz,
  -- The first day of the week it counted for, or null if it doesn't count.
  week_starts_on date,
  unique (account_id, id),
  constraint reset_has_five_results check
    (cardinality(results) = 5 and array_position(results, null) is null
      and results <@ array['to_do', 'clear', 'nothing', 'skipped']),
  constraint reset_finished_has_no_step_left check
    (finished_at is null or not results && array['to_do']),
  constraint reset_counts_when_all_clear check
    ((week_starts_on is not null)
      = (finished_at is not null and not results && array['to_do', 'skipped']))
);
create index resets_by_start on resets (account_id, started_at desc);
create index resets_by_week on resets (account_id, week_starts_on) where week_starts_on is not null;

create table reset_items (
  account_id uuid not null references accounts on delete cascade,
  reset_id uuid not null,
  step smallint not null check (step in (4, 5)),
  position int not null,
  task_id uuid,
  project_id uuid,
  answered_at timestamptz,
  primary key (reset_id, step, position),
  foreign key (account_id, reset_id) references resets (account_id, id) on delete cascade,
  foreign key (account_id, task_id) references tasks (account_id, id) on delete cascade,
  foreign key (account_id, project_id) references projects (account_id, id) on delete cascade,
  constraint reset_item_is_one_thing check (num_nonnulls(task_id, project_id) = 1),
  constraint reset_item_project_is_later check (project_id is null or step = 5)
);
create index reset_items_by_task on reset_items (account_id, task_id) where task_id is not null;
create index reset_items_by_project on reset_items (account_id, project_id)
  where project_id is not null;

create table reset_settings (
  account_id uuid primary key references accounts on delete cascade,
  -- The week the first loose end was sorted in, remembered even if that task is deleted.
  first_week_starts_on date,
  dismissed_week_starts_on date
);

alter table resets enable row level security;
alter table reset_items enable row level security;
alter table reset_settings enable row level security;
create policy own_account on resets to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
create policy own_account on reset_items to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
create policy own_account on reset_settings to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
grant select, insert on resets, reset_items, reset_settings to taskapp_product;
grant update (results, finished_at, week_starts_on) on resets to taskapp_product;
grant update (answered_at) on reset_items to taskapp_product;
grant update (first_week_starts_on, dismissed_week_starts_on) on reset_settings to taskapp_product;

-- Undo
drop table reset_items, resets, reset_settings;
revoke update (last_looked_at) on tasks from taskapp_product;
revoke update (last_looked_at) on projects from taskapp_product;
alter table tasks drop column last_looked_at;
alter table projects drop column last_looked_at;
