import { sql } from "kysely";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestDatabase, refuseRealDatabase, type TestDatabase } from "../test-database.ts";
import { brokenPrivacyRules } from "./database-rules.ts";

let real: TestDatabase;
let broken: TestDatabase;

beforeAll(async () => {
  [real, broken] = await Promise.all([createTestDatabase(), createTestDatabase()]);
});
afterAll(async () => {
  await Promise.all([real.drop(), broken.drop()]);
});

test("R-002 every table follows the account rules", async () => {
  expect(await brokenPrivacyRules(real.as("owner"))).toEqual([]);
});

test("R-002 the rule check notices each kind of mistake", async () => {
  const owner = broken.as("owner");
  await sql
    .raw(`
      -- Start from nothing, so the deliberately broken tables can use the real names.
      drop table tasks, places, projects, sessions, accounts;
      drop function current_account();

      create table accounts (id uuid primary key, password_hash text not null);
      alter table accounts enable row level security;
      create policy own on accounts using (true);
      create table parents (id uuid primary key, account_id uuid not null, unique (account_id, id));
      alter table parents enable row level security;
      create policy own on parents using (true);
      create table good (account_id uuid not null references accounts, parent_id uuid,
        constraint good_link foreign key (account_id, parent_id) references parents (account_id, id));
      alter table good enable row level security;
      create policy own on good using (true);
      create table no_account (id uuid);
      create table no_rule (account_id uuid not null);
      create table bad_link (account_id uuid not null,
        parent_id uuid constraint unsafe_link references parents);
      alter table bad_link enable row level security;
      create policy own on bad_link using (true);
      create view leak as select account_id from good;
      grant select on all tables in schema public to taskapp_product;
      grant select on good to taskapp_accounts;
    `)
    .execute(owner);

  const problems = await brokenPrivacyRules(owner);
  expect(problems.filter((problem) => !problem.startsWith("kysely_"))).toEqual([
    "accounts.password_hash is a secret the product role can read",
    "good is readable by the accounts role too",
    "leak has no per-account rule switched on",
    "leak has no required account_id",
    "no_account has no per-account rule switched on",
    "no_account has no required account_id",
    "no_rule has no per-account rule switched on",
    "unsafe_link links to parents without the account",
  ]);
});

test("AC-004.13 the rule check covers projects too", async () => {
  const owner = broken.as("owner");
  await sql
    .raw(`
      create table projects (id uuid primary key, account_id uuid not null);
      grant select, insert on projects to taskapp_product;
    `)
    .execute(owner);
  expect(await brokenPrivacyRules(owner)).toContain("projects has no per-account rule switched on");
  expect(await brokenPrivacyRules(owner)).not.toContain("projects has no required account_id");
});

test("AC-004.13 the accounts role can't read projects", async () => {
  await expect(sql`select * from projects`.execute(real.as("accounts"))).rejects.toThrow(
    /permission denied/,
  );
  expect(await real.as("product").selectFrom("projects").selectAll().execute()).toEqual([]);
});

test.each(["accounts", "product"] as const)("the %s role can't create tables", async (role) => {
  await expect(sql`create table sneaky (id int)`.execute(real.as(role))).rejects.toThrow(
    /permission denied/,
  );
});

test.each(["taskapp_preview", "taskapp_live", "test_", ""])("tests refuse to use %j", (name) => {
  expect(() => refuseRealDatabase(name)).toThrow(/only use databases named test_/);
});
