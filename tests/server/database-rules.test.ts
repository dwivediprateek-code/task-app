import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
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

describe("R-009 the database keeps due and bring back dates to real days", () => {
  let accountId: string;
  const at = new Date("2026-12-14T09:00:00Z");

  beforeAll(async () => {
    accountId = randomUUID();
    await real
      .as("owner")
      .insertInto("accounts")
      .values({
        id: accountId,
        email: "dates@example.com",
        email_key: "dates@example.com",
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "Europe/London",
        created_at: at,
        updated_at: at,
      })
      .execute();
  });

  function dated(over: {
    state?: "later" | "unsorted" | "with_others";
    due_on?: string | null;
    bring_back_on?: string | null;
  }) {
    return real
      .as("owner")
      .insertInto("tasks")
      .values({
        id: randomUUID(),
        account_id: accountId,
        words: "A dated task",
        note: "",
        state: over.state ?? "later",
        place_id: null,
        ready_since: null,
        done_at: null,
        last_change_id: null,
        words_before_sort: null,
        note_before_sort: null,
        with_whom: over.state === "with_others" ? "Sam" : null,
        handed_over_on: over.state === "with_others" ? "2026-12-14" : null,
        state_before_trash: null,
        trashed_at: null,
        project_id: null,
        trashed_with_project: false,
        due_on: over.due_on ?? null,
        bring_back_on: over.bring_back_on ?? null,
        created_at: at,
        updated_at: at,
      })
      .execute();
  }

  test("a task saved without dates has none", async () => {
    const id = randomUUID();
    await real
      .as("owner")
      .insertInto("tasks")
      .values({
        id,
        account_id: accountId,
        words: "No dates",
        note: "",
        state: "unsorted",
        place_id: null,
        ready_since: null,
        done_at: null,
        last_change_id: null,
        words_before_sort: null,
        note_before_sort: null,
        with_whom: null,
        handed_over_on: null,
        state_before_trash: null,
        trashed_at: null,
        project_id: null,
        trashed_with_project: false,
        due_on: null,
        bring_back_on: null,
        created_at: at,
        updated_at: at,
      })
      .execute();
    const row = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["due_on", "bring_back_on"])
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row).toEqual({ due_on: null, bring_back_on: null });
  });

  test("a due date is a real day in 2000 to 2099", async () => {
    for (const day of ["2000-01-01", "2099-12-31", "2028-02-29"]) {
      await dated({ due_on: day });
    }
    for (const day of ["1999-12-31", "2100-01-01", "2027-02-29"]) {
      await expect(dated({ due_on: day })).rejects.toThrow(/due_on_fits|date\/time field/);
    }
  });

  test("a bring back date is a real day in 2000 to 2099", async () => {
    for (const day of ["2000-01-01", "2099-12-31", "2028-02-29"]) {
      await dated({ bring_back_on: day });
    }
    for (const day of ["1999-12-31", "2100-01-01", "2027-02-29"]) {
      await expect(dated({ bring_back_on: day })).rejects.toThrow(
        /bring_back_on_fits|date\/time field/,
      );
    }
  });

  test("a loose end has no dates, because Unsorted is where a task that lost them goes", async () => {
    await expect(dated({ state: "unsorted", due_on: "2026-12-20" })).rejects.toThrow(
      /unsorted_has_no_dates/,
    );
    await expect(dated({ state: "unsorted", bring_back_on: "2026-12-20" })).rejects.toThrow(
      /unsorted_has_no_dates/,
    );
  });

  test("a task with someone has a due date but never a bring back date", async () => {
    await dated({ state: "with_others", due_on: "2026-12-20" });
    await expect(dated({ state: "with_others", bring_back_on: "2026-12-20" })).rejects.toThrow(
      /with_others_has_no_bring_back/,
    );
  });

  test("the product role may change only the two dates", async () => {
    const granted = await sql<{ due: boolean; bring_back: boolean }>`
      select has_column_privilege('taskapp_product', 'tasks', 'due_on', 'update') as due,
        has_column_privilege('taskapp_product', 'tasks', 'bring_back_on', 'update') as bring_back
    `.execute(real.as("owner"));
    expect(granted.rows).toEqual([{ due: true, bring_back: true }]);

    const accounts = await sql<{ allowed: boolean }>`
      select has_column_privilege('taskapp_accounts', 'tasks', 'due_on', 'select') as allowed
    `.execute(real.as("owner"));
    expect(accounts.rows).toEqual([{ allowed: false }]);
  });
});
