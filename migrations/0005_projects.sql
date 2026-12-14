-- Projects, and which one a task belongs to (R-007).
-- Only adds a table, columns, rules and indexes. Every task already saved stays as it is, in no project.
create table projects (
  id uuid primary key,
  account_id uuid not null references accounts on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  done_when text not null default '' check (char_length(done_when) <= 300),
  state text not null check (state in ('active', 'later', 'finished', 'trashed')),
  state_before_trash text check (state_before_trash in ('active', 'later', 'finished')),
  finished_at timestamptz,
  trashed_at timestamptz,
  last_change_id uuid not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  unique (account_id, id),
  constraint project_trash_is_whole check
    ((state = 'trashed') = (trashed_at is not null and state_before_trash is not null)),
  constraint project_trash_is_paired check
    ((trashed_at is null) = (state_before_trash is null)),
  constraint project_finished_has_moment check
    ((state = 'finished' or state_before_trash is not distinct from 'finished')
      = (finished_at is not null))
);
create index projects_by_state on projects (account_id, state);

alter table projects enable row level security;
create policy own_account on projects to taskapp_product
  using (account_id = current_account()) with check (account_id = current_account());
grant select, insert, delete on projects to taskapp_product;
grant update (name, done_when, state, state_before_trash, finished_at, trashed_at,
  last_change_id, updated_at) on projects to taskapp_product;

alter table tasks
  add column project_id uuid,
  add column trashed_with_project boolean not null default false,
  add constraint tasks_project_same_account foreign key (account_id, project_id)
    references projects (account_id, id) on delete set null (project_id),
  add constraint unsorted_has_no_project check (state <> 'unsorted' or project_id is null),
  add constraint trashed_with_project_is_trashed check
    (not trashed_with_project or state = 'trashed');
create index tasks_by_project on tasks (account_id, project_id) where project_id is not null;
grant update (project_id, trashed_with_project) on tasks to taskapp_product;

-- Undo
revoke update (project_id, trashed_with_project) on tasks from taskapp_product;
alter table tasks drop column project_id, drop column trashed_with_project;
drop table projects;
