import { type Kysely, sql } from "kysely";
import type { Tables } from "../../src/server/db/connect.ts";

/**
 * Reads the database's own description of itself and lists every way it breaks
 * "How accounts are kept apart" in specs/architecture.md. New tables are covered without being named.
 */
export async function brokenPrivacyRules(owner: Kysely<Tables>): Promise<string[]> {
  const found = await sql<{ problem: string }>`
    with mine as (
      select c.oid, c.relname as name, c.relrowsecurity as protected,
        exists (select from pg_attribute a where a.attrelid = c.oid
          and a.attname = case when c.relname = 'accounts' then 'id' else 'account_id' end
          and a.attnotnull) as has_account,
        exists (select from pg_policy p where p.polrelid = c.oid) as has_policy,
        exists (select from pg_attribute a where a.attrelid = c.oid and a.attnum > 0
          and not a.attisdropped
          and has_column_privilege('taskapp_product', c.oid, a.attnum,
            'select, insert, update, references')) or
          has_table_privilege('taskapp_product', c.oid, 'delete, truncate') as product_table
      from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
    )
    select name || ' has no required account_id' as problem from mine
      where product_table and not has_account
    union all
    select name || ' has no per-account rule switched on' from mine
      where product_table and not (protected and has_policy)
    union all
    select m.name || '.' || a.attname || ' is a secret the product role can read'
      from mine m join pg_attribute a on a.attrelid = m.oid and a.attnum > 0 and not a.attisdropped
      where a.attname ~ '(password|token|secret)'
        and has_column_privilege('taskapp_product', m.oid, a.attnum, 'select')
    union all
    select c.conname || ' links to ' || target.name || ' without the account'
      from pg_constraint c
      join mine source on source.oid = c.conrelid
      join mine target on target.oid = c.confrelid
      where c.contype = 'f' and target.name <> 'accounts'
        and source.product_table and target.product_table
        and not exists (
          select from unnest(c.conkey, c.confkey) as pair(from_column, to_column)
          join pg_attribute f on f.attrelid = c.conrelid and f.attnum = pair.from_column
          join pg_attribute t on t.attrelid = c.confrelid and t.attnum = pair.to_column
          where f.attname = 'account_id' and t.attname = 'account_id')
    union all
    select m.name || ' is readable by the accounts role too' from mine m
      where m.product_table and has_table_privilege('taskapp_accounts', m.oid, 'select')
    union all
    select relname || ' is owned by a working role' from pg_class
      where relowner in ('taskapp_accounts'::regrole, 'taskapp_product'::regrole)
    union all
    select rolname || ' can get around the rules' from pg_roles
      where rolname in ('taskapp_accounts', 'taskapp_product')
        and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)
    union all
    select r.rolname || ' can act as another role' from pg_auth_members m
      join pg_roles r on r.oid = m.member
      where r.rolname in ('taskapp_accounts', 'taskapp_product')
    union all
    select r.rolname || ' can create tables' from pg_roles r
      where r.rolname in ('taskapp_accounts', 'taskapp_product')
        and has_schema_privilege(r.oid, 'public', 'create')
    order by problem
  `.execute(owner);
  return found.rows.map((row) => row.problem);
}
