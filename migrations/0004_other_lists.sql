-- Handing a task over, keeping it, finishing it and putting it in Trash (R-005, R-008).
-- Only adds columns, rules and indexes. Every task already saved stays as it is.
alter table tasks
  add column with_whom text,
  add column handed_over_on date,
  add column state_before_trash text,
  add column trashed_at timestamptz,
  add constraint with_whom_is_whole check
    ((with_whom is null) = (handed_over_on is null)),
  add constraint with_whom_fits check
    (with_whom is null or char_length(with_whom) between 1 and 60),
  add constraint with_others_is_whole check
    (state <> 'with_others' or (with_whom is not null and place_id is null
      and ready_since is null and done_at is null and trashed_at is null)),
  add constraint with_whom_only_where_allowed check
    (with_whom is null or state in ('with_others', 'done', 'trashed')),
  add constraint trash_is_whole check
    ((state = 'trashed') = (trashed_at is not null and state_before_trash is not null)),
  add constraint state_before_trash_is_real check
    (state_before_trash is null or state_before_trash in
      ('unsorted', 'ready', 'with_others', 'later', 'done'));
create index tasks_with_others_waiting on tasks (account_id, handed_over_on, created_at)
  where state = 'with_others';
create index tasks_done_newest on tasks (account_id, done_at desc) where state = 'done';
create index tasks_trashed_newest on tasks (account_id, trashed_at desc) where state = 'trashed';

-- Only the new fields. Trash may delete a person's own rows; the database still does the filtering.
grant update (with_whom, handed_over_on, state_before_trash, trashed_at) on tasks to taskapp_product;
grant delete on tasks to taskapp_product;

-- Undo
revoke delete on tasks from taskapp_product;
revoke update (with_whom, handed_over_on, state_before_trash, trashed_at) on tasks from taskapp_product;
drop index if exists tasks_done_newest;
drop index if exists tasks_trashed_newest;
alter table tasks
  drop column with_whom, drop column handed_over_on,
  drop column state_before_trash, drop column trashed_at,
  drop constraint if exists with_whom_is_whole,
  drop constraint if exists with_whom_fits,
  drop constraint if exists with_others_is_whole,
  drop constraint if exists with_whom_only_where_allowed,
  drop constraint if exists trash_is_whole,
  drop constraint if exists state_before_trash_is_real;
