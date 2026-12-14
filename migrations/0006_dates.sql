-- Due and bring back dates (R-009). Plain days, with no time and no time zone.
-- Only adds columns, rules and an index. Every task already saved stays as it is, with no dates.
alter table tasks
  add column due_on date,
  add column bring_back_on date,
  add constraint due_on_fits check (due_on between '2000-01-01' and '2099-12-31'),
  add constraint bring_back_on_fits check (bring_back_on between '2000-01-01' and '2099-12-31'),
  add constraint unsorted_has_no_dates check
    (state <> 'unsorted' or (due_on is null and bring_back_on is null)),
  add constraint with_others_has_no_bring_back check
    (state <> 'with_others' or bring_back_on is null);
create index tasks_bring_back on tasks (account_id, bring_back_on) where bring_back_on is not null;
grant update (due_on, bring_back_on) on tasks to taskapp_product;

-- Undo
revoke update (due_on, bring_back_on) on tasks from taskapp_product;
alter table tasks drop column due_on, drop column bring_back_on;
