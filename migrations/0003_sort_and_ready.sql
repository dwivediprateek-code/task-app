-- Filing a loose end at a place, ticking it off, and undoing either (R-005, R-006).
-- Only adds columns and rules. Every thought already saved stays as it is.
alter table tasks
  add column place_id uuid,
  add column ready_since timestamptz,
  add column done_at timestamptz,
  add column last_change_id uuid,
  add column words_before_sort text,
  add column note_before_sort text,
  add foreign key (account_id, place_id) references places (account_id, id),
  add constraint unsorted_is_bare check
    (state <> 'unsorted' or (place_id is null and ready_since is null and done_at is null)),
  add constraint ready_has_place check
    (state <> 'ready' or (place_id is not null and ready_since is not null and done_at is null)),
  add constraint done_has_moment check (state <> 'done' or done_at is not null),
  add constraint before_sort_is_whole check
    ((words_before_sort is null) = (note_before_sort is null));
create index on tasks (account_id, place_id);

-- Only what a change of state touches. The ID, account and caught moment can never be rewritten.
grant update (words, note, state, place_id, ready_since, done_at, last_change_id,
  words_before_sort, note_before_sort, updated_at) on tasks to taskapp_product;

-- Undo
revoke update on tasks from taskapp_product;
delete from tasks where state <> 'unsorted';
alter table tasks
  drop column place_id, drop column ready_since, drop column done_at, drop column last_change_id,
  drop column words_before_sort, drop column note_before_sort,
  drop constraint if exists unsorted_is_bare, drop constraint if exists ready_has_place,
  drop constraint if exists done_has_moment, drop constraint if exists before_sort_is_whole;
