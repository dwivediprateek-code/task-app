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
      drop table reset_items, resets, reset_settings, reset_day_changes, tasks, places, projects,
        sessions, failed_tries, password_links, accounts;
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

describe("R-010 the database keeps a reset's progress honest", () => {
  let accountId: string;
  let otherAccountId: string;
  const at = new Date("2026-12-14T09:00:00Z");

  beforeAll(async () => {
    accountId = randomUUID();
    otherAccountId = randomUUID();
    await real
      .as("owner")
      .insertInto("accounts")
      .values([
        {
          id: accountId,
          email: "reset@example.com",
          email_key: "reset@example.com",
          password_hash: "scrypt$17$8$1$a$b",
          time_zone: "Europe/London",
          created_at: at,
          updated_at: at,
        },
        {
          id: otherAccountId,
          email: "other-reset@example.com",
          email_key: "other-reset@example.com",
          password_hash: "scrypt$17$8$1$c$d",
          time_zone: "Europe/London",
          created_at: at,
          updated_at: at,
        },
      ])
      .execute();
  });

  function reset(
    over: {
      id?: string;
      results?: string[];
      finished_at?: Date | null;
      week_starts_on?: string | null;
    } = {},
  ) {
    return real
      .as("owner")
      .insertInto("resets")
      .values({
        id: over.id ?? randomUUID(),
        account_id: accountId,
        started_at: at,
        results: over.results ?? ["to_do", "to_do", "to_do", "to_do", "to_do"],
        finished_at: over.finished_at ?? null,
        week_starts_on: over.week_starts_on ?? null,
      })
      .execute();
  }

  async function task(state: "later" | "with_others" = "later"): Promise<string> {
    const id = randomUUID();
    await real
      .as("owner")
      .insertInto("tasks")
      .values({
        id,
        account_id: accountId,
        words: "A reset task",
        note: "",
        state,
        place_id: null,
        ready_since: null,
        done_at: null,
        last_change_id: null,
        words_before_sort: null,
        note_before_sort: null,
        with_whom: state === "with_others" ? "Sam" : null,
        handed_over_on: state === "with_others" ? "2026-12-14" : null,
        state_before_trash: null,
        trashed_at: null,
        project_id: null,
        trashed_with_project: false,
        due_on: null,
        bring_back_on: null,
        last_looked_at: null,
        created_at: at,
        updated_at: at,
      })
      .execute();
    return id;
  }

  async function project(state: "active" | "later" = "active"): Promise<string> {
    const id = randomUUID();
    await real
      .as("owner")
      .insertInto("projects")
      .values({
        id,
        account_id: accountId,
        name: "A reset project",
        done_when: "",
        state,
        state_before_trash: null,
        finished_at: null,
        trashed_at: null,
        last_change_id: randomUUID(),
        last_looked_at: null,
        created_at: at,
        updated_at: at,
      })
      .execute();
    return id;
  }

  function item(over: {
    reset_id: string;
    step?: number;
    position?: number;
    task_id?: string | null;
    project_id?: string | null;
  }) {
    return real
      .as("owner")
      .insertInto("reset_items")
      .values({
        account_id: accountId,
        reset_id: over.reset_id,
        step: over.step ?? 4,
        position: over.position ?? 0,
        task_id: over.task_id ?? null,
        project_id: over.project_id ?? null,
        answered_at: null,
      })
      .execute();
  }

  test("a new reset starts with five steps still to do", async () => {
    const id = randomUUID();
    await reset({ id });
    const row = await real
      .as("owner")
      .selectFrom("resets")
      .select(["results", "finished_at", "week_starts_on"])
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row).toEqual({
      results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
      finished_at: null,
      week_starts_on: null,
    });
  });

  test("a reset always has five results, and only the four kinds", async () => {
    await expect(reset({ results: ["to_do", "to_do", "to_do", "to_do"] })).rejects.toThrow(
      /reset_has_five_results/,
    );
    await expect(
      reset({ results: ["to_do", "to_do", "to_do", "to_do", "to_do", "to_do"] }),
    ).rejects.toThrow(/reset_has_five_results/);
    await expect(
      reset({ results: ["to_do", "to_do", "to_do", "to_do", "nearly"] }),
    ).rejects.toThrow(/reset_has_five_results/);
    await reset({ results: ["clear", "nothing", "skipped", "to_do", "clear"] });
  });

  test("a finished reset has no step still to do", async () => {
    await expect(
      reset({ finished_at: at, results: ["clear", "clear", "clear", "clear", "to_do"] }),
    ).rejects.toThrow(/reset_finished_has_no_step_left/);
    await reset({
      finished_at: at,
      results: ["clear", "clear", "clear", "clear", "clear"],
      week_starts_on: "2026-12-13",
    });
  });

  test("a reset counts only when every step is clear or skipped", async () => {
    await expect(
      reset({
        finished_at: at,
        results: ["clear", "clear", "clear", "clear", "clear"],
        week_starts_on: "2026-12-13",
      }),
    ).resolves.toBeDefined();
    await expect(
      reset({
        results: ["clear", "clear", "clear", "clear", "clear"],
        week_starts_on: "2026-12-13",
      }),
    ).rejects.toThrow(/reset_counts_when_all_clear/);
    await expect(
      reset({
        finished_at: at,
        results: ["clear", "clear", "clear", "clear", "skipped"],
        week_starts_on: "2026-12-13",
      }),
    ).rejects.toThrow(/reset_counts_when_all_clear/);
    await reset({
      finished_at: at,
      results: ["clear", "clear", "clear", "clear", "skipped"],
    });
  });

  test("an item is exactly one task or one project, at step 4 or 5", async () => {
    const id = randomUUID();
    await reset({ id });
    await expect(item({ reset_id: id })).rejects.toThrow(/reset_item_is_one_thing/);
    const one = await task();
    await expect(
      item({ reset_id: id, task_id: one, project_id: await project("later") }),
    ).rejects.toThrow(/reset_item_is_one_thing/);
    await expect(item({ reset_id: id, step: 3, task_id: one })).rejects.toThrow(
      /reset_items_step_check/,
    );
    await item({ reset_id: id, task_id: one });
    await item({ reset_id: id, position: 1, step: 5, project_id: await project("later") });
  });

  test("only step 5 asks about a project", async () => {
    const id = randomUUID();
    await reset({ id });
    await expect(
      item({ reset_id: id, step: 4, project_id: await project("later") }),
    ).rejects.toThrow(/reset_item_project_is_later/);
  });

  test("the item's reset must belong to the same account", async () => {
    const theirs = randomUUID();
    await real
      .as("owner")
      .insertInto("resets")
      .values({
        id: theirs,
        account_id: otherAccountId,
        started_at: at,
        results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
        finished_at: null,
        week_starts_on: null,
      })
      .execute();
    await expect(item({ reset_id: theirs, task_id: await task() })).rejects.toThrow(
      /violates foreign key/i,
    );
  });

  test("purging a task takes its reset item with it", async () => {
    const id = randomUUID();
    await reset({ id });
    const taskId = await task();
    await item({ reset_id: id, task_id: taskId });
    await real.as("owner").deleteFrom("tasks").where("id", "=", taskId).execute();
    const left = await real
      .as("owner")
      .selectFrom("reset_items")
      .select("position")
      .where("reset_id", "=", id)
      .execute();
    expect(left).toEqual([]);
  });

  test("an account has one set of reset settings", async () => {
    await real
      .as("owner")
      .insertInto("reset_settings")
      .values({
        account_id: accountId,
        first_week_starts_on: "2026-12-13",
        dismissed_week_starts_on: null,
      })
      .execute();
    await expect(
      real
        .as("owner")
        .insertInto("reset_settings")
        .values({
          account_id: accountId,
          first_week_starts_on: null,
          dismissed_week_starts_on: null,
        })
        .execute(),
    ).rejects.toThrow(/duplicate key/);
  });

  test("the product role may change only progress, answers and settings", async () => {
    const granted = await sql<{
      results: boolean;
      finished: boolean;
      week: boolean;
      answered: boolean;
      first_week: boolean;
      dismissed: boolean;
      looked_task: boolean;
      looked_project: boolean;
    }>`
      select
        has_column_privilege('taskapp_product', 'resets', 'results', 'update') as results,
        has_column_privilege('taskapp_product', 'resets', 'finished_at', 'update') as finished,
        has_column_privilege('taskapp_product', 'resets', 'week_starts_on', 'update') as week,
        has_column_privilege('taskapp_product', 'reset_items', 'answered_at', 'update') as answered,
        has_column_privilege('taskapp_product', 'reset_settings', 'first_week_starts_on', 'update')
          as first_week,
        has_column_privilege('taskapp_product', 'reset_settings', 'dismissed_week_starts_on',
          'update') as dismissed,
        has_column_privilege('taskapp_product', 'tasks', 'last_looked_at', 'update') as looked_task,
        has_column_privilege('taskapp_product', 'projects', 'last_looked_at', 'update')
          as looked_project
    `.execute(real.as("owner"));
    expect(granted.rows).toEqual([
      {
        results: true,
        finished: true,
        week: true,
        answered: true,
        first_week: true,
        dismissed: true,
        looked_task: true,
        looked_project: true,
      },
    ]);

    await expect(
      real
        .as("product")
        .updateTable("resets")
        .set({ started_at: new Date() })
        .where("account_id", "=", accountId)
        .execute(),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("R-001 the accounts role can change a password and handle links and tries", () => {
  let accountId: string;
  const at = new Date("2026-12-15T09:00:00Z");
  const secretHash = Buffer.alloc(32, 7);

  beforeAll(async () => {
    accountId = randomUUID();
    await real
      .as("owner")
      .insertInto("accounts")
      .values({
        id: accountId,
        email: "safety@example.com",
        email_key: "safety@example.com",
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "Europe/London",
        created_at: at,
        updated_at: at,
      })
      .execute();
  });

  test("the owner can make a link, and the accounts role can read and delete it but not make one", async () => {
    const owner = real.as("owner");
    await owner
      .insertInto("password_links")
      .values({ account_id: accountId, secret_hash: secretHash, expires_at: at })
      .execute();

    const accounts = real.as("accounts");
    const found = await accounts
      .selectFrom("password_links")
      .select(["account_id", "secret_hash", "expires_at"])
      .where("account_id", "=", accountId)
      .executeTakeFirstOrThrow();
    expect(found.secret_hash).toEqual(secretHash);

    await expect(
      accounts
        .insertInto("password_links")
        .values({ account_id: accountId, secret_hash: Buffer.alloc(32, 8), expires_at: at })
        .execute(),
    ).rejects.toThrow(/permission denied/);
    await expect(
      accounts
        .updateTable("password_links")
        .set({ expires_at: new Date(at.getTime() + 1000) })
        .where("account_id", "=", accountId)
        .execute(),
    ).rejects.toThrow(/permission denied/);

    await accounts.deleteFrom("password_links").where("account_id", "=", accountId).execute();
    expect(await owner.selectFrom("password_links").selectAll().execute()).toEqual([]);
  });

  test("the accounts role can add, read and delete failed tries", async () => {
    const accounts = real.as("accounts");
    await accounts
      .insertInto("failed_tries")
      .values({ subject: secretHash, tried_at: at })
      .execute();
    const tries = await accounts.selectFrom("failed_tries").selectAll().execute();
    expect(tries.map((row) => row.subject)).toEqual([secretHash]);
    expect(typeof tries[0]?.id).toBe("string");

    await accounts.deleteFrom("failed_tries").where("subject", "=", secretHash).execute();
    expect(await real.as("owner").selectFrom("failed_tries").selectAll().execute()).toEqual([]);
  });

  test("the accounts role can change a password, but never an email and never remove an account", async () => {
    const accounts = real.as("accounts");
    await accounts
      .updateTable("accounts")
      .set({ password_hash: "scrypt$4$8$1$c$d", updated_at: at })
      .where("id", "=", accountId)
      .execute();

    await expect(
      accounts
        .updateTable("accounts")
        .set({ email: "changed@example.com" })
        .where("id", "=", accountId)
        .execute(),
    ).rejects.toThrow(/permission denied/);
    await expect(
      accounts
        .updateTable("accounts")
        .set({ email_key: "changed@example.com" })
        .where("id", "=", accountId)
        .execute(),
    ).rejects.toThrow(/permission denied/);
    await expect(
      accounts.deleteFrom("accounts").where("id", "=", accountId).execute(),
    ).rejects.toThrow(/permission denied/);
  });

  test("the product role can read neither table", async () => {
    for (const table of ["failed_tries", "password_links"] as const) {
      await expect(
        sql`select * from ${sql.table(table)}`.execute(real.as("product")),
      ).rejects.toThrow(/permission denied/);
    }
  });
});

describe("R-004, R-009, R-010 the database keeps places, time zone and reset day changes valid", () => {
  let accountId: string;
  let computerId: string;
  let callsId: string;
  let anywhereId: string;
  const at = new Date("2026-12-15T09:00:00Z");

  beforeAll(async () => {
    accountId = randomUUID();
    computerId = randomUUID();
    callsId = randomUUID();
    anywhereId = randomUUID();
    const owner = real.as("owner");
    await owner
      .insertInto("accounts")
      .values({
        id: accountId,
        email: "places-rules@example.com",
        email_key: "places-rules@example.com",
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "Europe/London",
        created_at: at,
        updated_at: at,
      })
      .execute();
    await owner
      .insertInto("places")
      .values([
        {
          id: computerId,
          account_id: accountId,
          name: "Computer",
          colour: "blue",
          position: 0,
          is_anywhere: false,
          created_at: at,
          updated_at: at,
        },
        {
          id: callsId,
          account_id: accountId,
          name: "Calls",
          colour: "green",
          position: 1,
          is_anywhere: false,
          created_at: at,
          updated_at: at,
        },
        {
          id: anywhereId,
          account_id: accountId,
          name: "Anywhere",
          colour: "lilac",
          position: 2,
          is_anywhere: true,
          created_at: at,
          updated_at: at,
        },
      ])
      .execute();
  });

  function insertPlace(over: {
    id?: string;
    name?: string;
    colour?: string;
    position?: number;
    is_anywhere?: boolean;
  }) {
    return real
      .as("owner")
      .insertInto("places")
      .values({
        id: over.id ?? randomUUID(),
        account_id: accountId,
        name: over.name ?? "Errands",
        colour: over.colour ?? "yellow",
        position: over.position ?? 3,
        is_anywhere: over.is_anywhere ?? false,
        created_at: at,
        updated_at: at,
      })
      .execute();
  }

  test("each place rule refuses invalid data", async () => {
    await expect(insertPlace({ colour: "chartreuse" })).rejects.toThrow(/place_colour_is_known/);
    await expect(insertPlace({ name: " Errands" })).rejects.toThrow(/place_name_is_trimmed/);
    await expect(insertPlace({ name: "Errands " })).rejects.toThrow(/place_name_is_trimmed/);
    await expect(insertPlace({ colour: "blue" })).rejects.toThrow(/place_colour_once/);
    await expect(insertPlace({ position: 0 })).rejects.toThrow(/place_position_once/);
    await expect(insertPlace({ name: "computer" })).rejects.toThrow(/place_name_once/);
    await expect(insertPlace({ name: "anywhere" })).rejects.toThrow(/place_name_once/);
    await expect(
      insertPlace({ name: "Elsewhere", colour: "sand", position: 4, is_anywhere: true }),
    ).rejects.toThrow(/anywhere_keeps_its_name/);
    await expect(
      real
        .as("owner")
        .updateTable("places")
        .set({ name: "Everywhere" })
        .where("id", "=", anywhereId)
        .execute(),
    ).rejects.toThrow(/anywhere_keeps_its_name/);
  });

  test("swapping two colours and renumbering positions work in one statement", async () => {
    const product = real.as("product");
    await product.transaction().execute(async (tx) => {
      await sql`select set_config('app.account_id', ${accountId}, true)`.execute(tx);
      await sql`
        update places
        set colour = case id when ${computerId}::uuid then 'green' else 'blue' end,
            updated_at = ${at}
        where id in (${computerId}::uuid, ${callsId}::uuid)
      `.execute(tx);
      await sql`
        update places
        set position = case id
          when ${anywhereId}::uuid then 0
          when ${computerId}::uuid then 1
          when ${callsId}::uuid then 2
        end,
        updated_at = ${at}
        where id in (${anywhereId}::uuid, ${computerId}::uuid, ${callsId}::uuid)
      `.execute(tx);
    });

    const rows = await real
      .as("owner")
      .selectFrom("places")
      .select(["id", "colour", "position"])
      .where("account_id", "=", accountId)
      .orderBy("position")
      .execute();
    expect(rows).toEqual([
      { id: anywhereId, colour: "lilac", position: 0 },
      { id: computerId, colour: "green", position: 1 },
      { id: callsId, colour: "blue", position: 2 },
    ]);
  });

  test("the product role can't add, delete or rewrite Anywhere's flag", async () => {
    const product = real.as("product");
    await expect(
      product.transaction().execute(async (tx) => {
        await sql`select set_config('app.account_id', ${accountId}, true)`.execute(tx);
        await tx
          .insertInto("places")
          .values({
            id: randomUUID(),
            account_id: accountId,
            name: "Anywhere",
            colour: "pink",
            position: 5,
            is_anywhere: true,
            created_at: at,
            updated_at: at,
          })
          .execute();
      }),
    ).rejects.toThrow(/row-level security/);

    const deleted = await product.transaction().execute(async (tx) => {
      await sql`select set_config('app.account_id', ${accountId}, true)`.execute(tx);
      return tx.deleteFrom("places").where("id", "=", anywhereId).executeTakeFirst();
    });
    expect(Number(deleted.numDeletedRows)).toBe(0);

    await expect(
      product.transaction().execute(async (tx) => {
        await sql`select set_config('app.account_id', ${accountId}, true)`.execute(tx);
        await tx
          .updateTable("places")
          .set({ is_anywhere: false })
          .where("id", "=", anywhereId)
          .execute();
      }),
    ).rejects.toThrow(/permission denied/);
  });

  test("removing an account still removes its Anywhere and reset day changes", async () => {
    const doomed = randomUUID();
    const owner = real.as("owner");
    await owner
      .insertInto("accounts")
      .values({
        id: doomed,
        email: "doomed-places@example.com",
        email_key: "doomed-places@example.com",
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "UTC",
        created_at: at,
        updated_at: at,
      })
      .execute();
    await owner
      .insertInto("places")
      .values({
        id: randomUUID(),
        account_id: doomed,
        name: "Anywhere",
        colour: "lilac",
        position: 0,
        is_anywhere: true,
        created_at: at,
        updated_at: at,
      })
      .execute();
    await owner
      .insertInto("reset_day_changes")
      .values({
        account_id: doomed,
        starts_on: "2026-12-21",
        day: 1,
        stretched_from: "2026-12-13",
        created_at: at,
      })
      .execute();

    await owner.deleteFrom("accounts").where("id", "=", doomed).execute();
    expect(
      await owner.selectFrom("places").select("id").where("account_id", "=", doomed).execute(),
    ).toEqual([]);
    expect(
      await owner
        .selectFrom("reset_day_changes")
        .select("starts_on")
        .where("account_id", "=", doomed)
        .execute(),
    ).toEqual([]);
  });

  test("the accounts role can change time_zone and nothing new besides", async () => {
    const accounts = real.as("accounts");
    await accounts
      .updateTable("accounts")
      .set({ time_zone: "Asia/Kolkata", updated_at: at })
      .where("id", "=", accountId)
      .execute();
    const row = await real
      .as("owner")
      .selectFrom("accounts")
      .select("time_zone")
      .where("id", "=", accountId)
      .executeTakeFirstOrThrow();
    expect(row.time_zone).toBe("Asia/Kolkata");

    await expect(
      accounts
        .updateTable("accounts")
        .set({ email: "still-no@example.com" })
        .where("id", "=", accountId)
        .execute(),
    ).rejects.toThrow(/permission denied/);
    await expect(
      accounts
        .updateTable("accounts")
        .set({ created_at: at })
        .where("id", "=", accountId)
        .execute(),
    ).rejects.toThrow(/permission denied/);
    await expect(sql`select * from reset_day_changes`.execute(accounts)).rejects.toThrow(
      /permission denied/,
    );
  });

  test("reset_day_changes checks weekday and week length", async () => {
    const owner = real.as("owner");
    // 2026-12-21 is a Monday (1).
    await owner
      .insertInto("reset_day_changes")
      .values({
        account_id: accountId,
        starts_on: "2026-12-21",
        day: 1,
        stretched_from: "2026-12-13",
        created_at: at,
      })
      .execute();

    // Wrong weekday (2026-12-22 is Tuesday, not Monday).
    await expect(
      owner
        .insertInto("reset_day_changes")
        .values({
          account_id: accountId,
          starts_on: "2026-12-22",
          day: 1,
          stretched_from: "2026-12-13",
          created_at: at,
        })
        .execute(),
    ).rejects.toThrow(/reset_day_change_starts_on_its_day/);

    // Week longer than 13 days (2027-01-04 - 2026-12-21 = 14).
    await expect(
      owner
        .insertInto("reset_day_changes")
        .values({
          account_id: accountId,
          starts_on: "2027-01-04",
          day: 1,
          stretched_from: "2026-12-21",
          created_at: at,
        })
        .execute(),
    ).rejects.toThrow(/reset_day_change_week_length/);

    // Zero or negative length.
    await expect(
      owner
        .insertInto("reset_day_changes")
        .values({
          account_id: accountId,
          starts_on: "2026-12-28",
          day: 1,
          stretched_from: "2026-12-28",
          created_at: at,
        })
        .execute(),
    ).rejects.toThrow(/reset_day_change_week_length/);

    // Day out of range.
    await expect(
      owner
        .insertInto("reset_day_changes")
        .values({
          account_id: accountId,
          starts_on: "2026-12-28",
          day: 8,
          stretched_from: "2026-12-21",
          created_at: at,
        })
        .execute(),
    ).rejects.toThrow(/reset_day_changes_day_check|reset_day_change_starts_on_its_day/);

    // Product role can select, insert and delete, never update.
    const product = real.as("product");
    await expect(
      product.transaction().execute(async (tx) => {
        await sql`select set_config('app.account_id', ${accountId}, true)`.execute(tx);
        await tx
          .updateTable("reset_day_changes")
          .set({ day: 2 })
          .where("starts_on", "=", "2026-12-21")
          .execute();
      }),
    ).rejects.toThrow(/permission denied/);
  });
});
