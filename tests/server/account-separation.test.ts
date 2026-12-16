import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

let real: TestDatabase;
let database: Database;
let accountA: string;
let accountB: string;
let taskA: string;
let taskB: string;
let placeA: string;
let placeB: string;

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
  accountA = randomUUID();
  accountB = randomUUID();
  taskA = randomUUID();
  taskB = randomUUID();
  placeA = randomUUID();
  placeB = randomUUID();

  const owner = real.as("owner");
  const now = new Date("2026-12-13T09:00:00Z");
  await owner
    .insertInto("accounts")
    .values([
      {
        id: accountA,
        email: "a@example.com",
        email_key: "a@example.com",
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "UTC",
        created_at: now,
        updated_at: now,
      },
      {
        id: accountB,
        email: "b@example.com",
        email_key: "b@example.com",
        password_hash: "scrypt$17$8$1$c$d",
        time_zone: "UTC",
        created_at: now,
        updated_at: now,
      },
    ])
    .execute();
  await owner
    .insertInto("places")
    .values([
      {
        id: placeA,
        account_id: accountA,
        name: "Computer",
        colour: "blue",
        position: 0,
        is_anywhere: false,
        created_at: now,
        updated_at: now,
      },
      {
        id: placeB,
        account_id: accountB,
        name: "Computer",
        colour: "blue",
        position: 0,
        is_anywhere: false,
        created_at: now,
        updated_at: now,
      },
    ])
    .execute();
  await owner
    .insertInto("tasks")
    .values([
      {
        id: taskA,
        account_id: accountA,
        words: "A's thought",
        note: "",
        state: "unsorted",
        trashed_with_project: false,
        created_at: now,
        updated_at: now,
      },
      {
        id: taskB,
        account_id: accountB,
        words: "B's thought",
        note: "",
        state: "unsorted",
        trashed_with_project: false,
        created_at: now,
        updated_at: now,
      },
    ])
    .execute();
});
afterAll(async () => {
  await database.close();
  await real.drop();
});

test("AC-001.4 a request sees only the account it names", async () => {
  const seen = await database.withAccount(accountA, (product) =>
    product.selectFrom("tasks").select("id").execute(),
  );
  expect(seen).toEqual([{ id: taskA }]);
});

test("AC-001.4 another account's record is not found, as if it didn't exist", async () => {
  const seen = await database.withAccount(accountA, (product) =>
    product.selectFrom("tasks").selectAll().where("id", "=", taskB).execute(),
  );
  expect(seen).toEqual([]);
});

test("AC-001.4 creating a record under another account changes nothing", async () => {
  await expect(
    database.withAccount(accountA, (product) =>
      product
        .insertInto("tasks")
        .values({
          id: randomUUID(),
          account_id: accountB,
          words: "slipped in",
          note: "",
          state: "unsorted",
          trashed_with_project: false,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute(),
    ),
  ).rejects.toThrow(/row-level security/);

  const words = await real
    .as("owner")
    .selectFrom("tasks")
    .select("words")
    .orderBy("words")
    .execute();
  expect(words).toEqual([{ words: "A's thought" }, { words: "B's thought" }]);
});

test("AC-001.4 the product role alone sees nothing without an account", async () => {
  const seen = await real.as("product").selectFrom("tasks").selectAll().execute();
  expect(seen).toEqual([]);
});

test("AC-001.4 the product role can't read password hashes or sessions", async () => {
  const product = real.as("product");
  await expect(sql`select password_hash from accounts`.execute(product)).rejects.toThrow(
    /permission denied/,
  );
  await expect(sql`select * from sessions`.execute(product)).rejects.toThrow(/permission denied/);
});

test("AC-001.4 the accounts role can't read thoughts", async () => {
  await expect(sql`select * from tasks`.execute(real.as("accounts"))).rejects.toThrow(
    /permission denied/,
  );
});

test("AC-005.12 another account's dates are not found, and changing them changes nothing", async () => {
  const theirs = await readyTask(accountB);
  await database.withAccount(accountB, (product) =>
    product
      .updateTable("tasks")
      .set({ due_on: "2027-01-20", bring_back_on: "2027-01-10" })
      .where("id", "=", theirs)
      .execute(),
  );

  const seen = await database.withAccount(accountA, (product) =>
    product.selectFrom("tasks").selectAll().where("id", "=", theirs).execute(),
  );
  expect(seen).toEqual([]);

  const changed = await database.withAccount(accountA, (product) =>
    product
      .updateTable("tasks")
      .set({ due_on: "2027-02-01", bring_back_on: null })
      .where("id", "=", theirs)
      .executeTakeFirst(),
  );
  expect(Number(changed.numUpdatedRows)).toBe(0);

  const row = await real
    .as("owner")
    .selectFrom("tasks")
    .select(["due_on", "bring_back_on"])
    .where("id", "=", theirs)
    .executeTakeFirstOrThrow();
  expect(row).toEqual({ due_on: "2027-01-20", bring_back_on: "2027-01-10" });
});

describe("AC-002.12 the database keeps filed and ticked tasks apart too", () => {
  test("filing at another account's place changes nothing", async () => {
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("tasks")
          .set({ state: "ready", place_id: placeB, ready_since: new Date() })
          .where("id", "=", taskA)
          .execute(),
      ),
    ).rejects.toThrow(/foreign key|violates foreign key/i);

    const task = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["state", "place_id"])
      .where("id", "=", taskA)
      .executeTakeFirstOrThrow();
    expect(task).toEqual({ state: "unsorted", place_id: null });
  });

  test("changing another account's task does nothing", async () => {
    const changed = await database.withAccount(accountA, (product) =>
      product
        .updateTable("tasks")
        .set({ words: "changed by the wrong account" })
        .where("id", "=", taskB)
        .executeTakeFirst(),
    );
    expect(Number(changed.numUpdatedRows)).toBe(0);

    const task = await real
      .as("owner")
      .selectFrom("tasks")
      .select("words")
      .where("id", "=", taskB)
      .executeTakeFirstOrThrow();
    expect(task.words).toBe("B's thought");
  });

  test("the account and caught moment can't be rewritten", async () => {
    for (const column of ["account_id", "created_at"] as const) {
      const value = column === "account_id" ? accountB : new Date();
      await expect(
        real
          .as("product")
          .updateTable("tasks")
          .set({ [column]: value } as never)
          .where("id", "=", taskA)
          .execute(),
      ).rejects.toThrow(/permission denied/);
    }
  });

  test("a Ready task without a place is refused", async () => {
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("tasks")
          .set({ state: "ready", ready_since: new Date() })
          .where("id", "=", taskA)
          .execute(),
      ),
    ).rejects.toThrow(/ready_has_place/);
  });

  test("deleting an account with filed tasks works", async () => {
    const owner = real.as("owner");
    const accountId = randomUUID();
    const now = new Date("2026-12-13T10:00:00Z");
    await owner
      .insertInto("accounts")
      .values({
        id: accountId,
        email: "gone@example.com",
        email_key: "gone@example.com",
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "UTC",
        created_at: now,
        updated_at: now,
      })
      .execute();
    const placeId = randomUUID();
    await owner
      .insertInto("places")
      .values({
        id: placeId,
        account_id: accountId,
        name: "Home",
        colour: "coral",
        position: 0,
        is_anywhere: false,
        created_at: now,
        updated_at: now,
      })
      .execute();
    await owner
      .insertInto("tasks")
      .values({
        id: randomUUID(),
        account_id: accountId,
        words: "A filed task",
        note: "",
        state: "ready",
        trashed_with_project: false,
        place_id: placeId,
        ready_since: now,
        done_at: null,
        last_change_id: randomUUID(),
        words_before_sort: "A filed task",
        note_before_sort: "",
        created_at: now,
        updated_at: now,
      })
      .execute();

    await owner.deleteFrom("accounts").where("id", "=", accountId).execute();
    const left = await owner
      .selectFrom("tasks")
      .select("id")
      .where("account_id", "=", accountId)
      .execute();
    expect(left).toEqual([]);
  });
});

async function newTask(accountId: string): Promise<string> {
  const id = randomUUID();
  const at = new Date("2026-12-13T11:00:00Z");
  await real
    .as("owner")
    .insertInto("tasks")
    .values({
      id,
      account_id: accountId,
      words: "A task for the state rules",
      note: "",
      state: "unsorted",
      trashed_with_project: false,
      created_at: at,
      updated_at: at,
    })
    .execute();
  return id;
}

describe("AC-003.1 to AC-003.7 the database keeps each state honest", () => {
  test("With others needs a name and a day", async () => {
    const id = await newTask(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product.updateTable("tasks").set({ state: "with_others" }).where("id", "=", id).execute(),
      ),
    ).rejects.toThrow(/with_others_is_whole/);

    await database.withAccount(accountA, (product) =>
      product
        .updateTable("tasks")
        .set({ state: "with_others", with_whom: "Sam", handed_over_on: "2026-12-13" })
        .where("id", "=", id)
        .execute(),
    );
    const row = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["state", "with_whom", "handed_over_on", "place_id"])
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row).toEqual({
      state: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-13",
      place_id: null,
    });
  });

  test("a name is only kept where it belongs, and comes with its day", async () => {
    const later = await newTask(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("tasks")
          .set({ state: "later", with_whom: "Sam", handed_over_on: "2026-12-13" })
          .where("id", "=", later)
          .execute(),
      ),
    ).rejects.toThrow(/with_whom_only_where_allowed/);

    const bare = await newTask(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("tasks")
          .set({ handed_over_on: "2026-12-13" })
          .where("id", "=", bare)
          .execute(),
      ),
    ).rejects.toThrow(/with_whom_is_whole/);
  });

  test("a long name is refused", async () => {
    const id = await newTask(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("tasks")
          .set({ state: "with_others", with_whom: "n".repeat(61), handed_over_on: "2026-12-13" })
          .where("id", "=", id)
          .execute(),
      ),
    ).rejects.toThrow(/with_whom_fits/);
  });

  test("Trash needs the state it came from and the moment", async () => {
    const id = await newTask(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product.updateTable("tasks").set({ state: "trashed" }).where("id", "=", id).execute(),
      ),
    ).rejects.toThrow(/trash_is_whole/);

    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("tasks")
          .set({ state: "trashed", state_before_trash: "trashed", trashed_at: new Date() })
          .where("id", "=", id)
          .execute(),
      ),
    ).rejects.toThrow(/state_before_trash_is_real/);

    await database.withAccount(accountA, (product) =>
      product
        .updateTable("tasks")
        .set({ state: "trashed", state_before_trash: "unsorted", trashed_at: new Date() })
        .where("id", "=", id)
        .execute(),
    );
    const row = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["state", "state_before_trash"])
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(row).toEqual({ state: "trashed", state_before_trash: "unsorted" });
  });

  test("the product role deletes only its own tasks", async () => {
    const mine = await newTask(accountA);
    const theirs = await newTask(accountB);
    const own = await database.withAccount(accountA, (product) =>
      product.deleteFrom("tasks").where("id", "=", mine).executeTakeFirst(),
    );
    expect(Number(own.numDeletedRows)).toBe(1);

    const other = await database.withAccount(accountA, (product) =>
      product.deleteFrom("tasks").where("id", "=", theirs).executeTakeFirst(),
    );
    expect(Number(other.numDeletedRows)).toBe(0);
    const left = await real
      .as("owner")
      .selectFrom("tasks")
      .select("id")
      .where("id", "=", theirs)
      .execute();
    expect(left).toEqual([{ id: theirs }]);
  });
});

async function newProject(accountId: string): Promise<string> {
  const id = randomUUID();
  const at = new Date("2026-12-13T12:00:00Z");
  await real
    .as("owner")
    .insertInto("projects")
    .values({
      id,
      account_id: accountId,
      name: "Move house",
      done_when: "",
      state: "active",
      state_before_trash: null,
      finished_at: null,
      trashed_at: null,
      last_change_id: randomUUID(),
      created_at: at,
      updated_at: at,
    })
    .execute();
  return id;
}

async function readyTask(accountId: string): Promise<string> {
  const id = await newTask(accountId);
  await database.withAccount(accountId, (product) =>
    product
      .updateTable("tasks")
      .set({
        state: "ready",
        place_id: accountId === accountA ? placeA : placeB,
        ready_since: new Date(),
      })
      .where("id", "=", id)
      .execute(),
  );
  return id;
}

describe("AC-004.13 the database keeps projects and their tasks apart too", () => {
  test("a project's name is 1 to 120 characters, and Done when is up to 300", async () => {
    await expect(
      real
        .as("owner")
        .insertInto("projects")
        .values({
          id: randomUUID(),
          account_id: accountA,
          name: "",
          done_when: "",
          state: "active",
          state_before_trash: null,
          finished_at: null,
          trashed_at: null,
          last_change_id: randomUUID(),
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute(),
    ).rejects.toThrow(/projects_name_check/);
    await expect(
      real
        .as("owner")
        .insertInto("projects")
        .values({
          id: randomUUID(),
          account_id: accountA,
          name: "n".repeat(121),
          done_when: "",
          state: "active",
          state_before_trash: null,
          finished_at: null,
          trashed_at: null,
          last_change_id: randomUUID(),
          created_at: new Date(),
          updated_at: new Date(),
        })
        .execute(),
    ).rejects.toThrow(/projects_name_check/);

    const project = await newProject(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("projects")
          .set({ done_when: "d".repeat(301) })
          .where("id", "=", project)
          .execute(),
      ),
    ).rejects.toThrow(/projects_done_when_check/);
  });

  test("only the four states are allowed", async () => {
    const project = await newProject(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("projects")
          .set({ state: "paused" as never })
          .where("id", "=", project)
          .execute(),
      ),
    ).rejects.toThrow(/projects_state_check/);
  });

  test("Trash needs the state it came from and the moment, and they come together", async () => {
    const project = await newProject(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("projects")
          .set({ state: "trashed" })
          .where("id", "=", project)
          .execute(),
      ),
    ).rejects.toThrow(/project_trash_is_whole/);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("projects")
          .set({ state: "trashed", trashed_at: new Date() })
          .where("id", "=", project)
          .execute(),
      ),
    ).rejects.toThrow(/project_trash_is_paired/);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("projects")
          .set({ state: "trashed", state_before_trash: "trashed" as never, trashed_at: new Date() })
          .where("id", "=", project)
          .execute(),
      ),
    ).rejects.toThrow(/projects_state_before_trash_check/);
  });

  test("only a finished project has a finished moment", async () => {
    const project = await newProject(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("projects")
          .set({ state: "finished" })
          .where("id", "=", project)
          .execute(),
      ),
    ).rejects.toThrow(/project_finished_has_moment/);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("projects")
          .set({ finished_at: new Date() })
          .where("id", "=", project)
          .execute(),
      ),
    ).rejects.toThrow(/project_finished_has_moment/);
  });

  test("a loose end can't be in a project", async () => {
    const project = await newProject(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product.updateTable("tasks").set({ project_id: project }).where("id", "=", taskA).execute(),
      ),
    ).rejects.toThrow(/unsorted_has_no_project/);
  });

  test("only a task in Trash can say it went with its project", async () => {
    const project = await newProject(accountA);
    const id = await readyTask(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .updateTable("tasks")
          .set({ project_id: project, trashed_with_project: true })
          .where("id", "=", id)
          .execute(),
      ),
    ).rejects.toThrow(/trashed_with_project_is_trashed/);
  });

  test("another account's project is invisible, and a task can't join it", async () => {
    const theirs = await newProject(accountB);
    const seen = await database.withAccount(accountA, (product) =>
      product.selectFrom("projects").selectAll().where("id", "=", theirs).execute(),
    );
    expect(seen).toEqual([]);

    const id = await readyTask(accountA);
    await expect(
      database.withAccount(accountA, (product) =>
        product.updateTable("tasks").set({ project_id: theirs }).where("id", "=", id).execute(),
      ),
    ).rejects.toThrow(/tasks_project_same_account/);

    await expect(
      database.withAccount(accountA, (product) =>
        product
          .insertInto("projects")
          .values({
            id: randomUUID(),
            account_id: accountB,
            name: "Slipped in",
            done_when: "",
            state: "active",
            state_before_trash: null,
            finished_at: null,
            trashed_at: null,
            last_change_id: randomUUID(),
            created_at: new Date(),
            updated_at: new Date(),
          })
          .execute(),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  test("the product role sees only the account it names", async () => {
    const mine = await newProject(accountA);
    const theirs = await newProject(accountB);
    const seen = await database.withAccount(accountA, (product) =>
      product.selectFrom("projects").select("id").where("id", "in", [mine, theirs]).execute(),
    );
    expect(seen).toEqual([{ id: mine }]);
    const hidden = await real
      .as("product")
      .selectFrom("projects")
      .select("id")
      .where("id", "in", [mine, theirs])
      .execute();
    expect(hidden).toEqual([]);
    expect(theirs).not.toBe(mine);
  });

  test("the account and caught moment can't be rewritten", async () => {
    const project = await newProject(accountA);
    for (const column of ["account_id", "created_at"] as const) {
      const value = column === "account_id" ? accountB : new Date();
      await expect(
        real
          .as("product")
          .updateTable("projects")
          .set({ [column]: value } as never)
          .where("id", "=", project)
          .execute(),
      ).rejects.toThrow(/permission denied/);
    }
  });

  test("deleting a project only clears the link on its tasks", async () => {
    const project = await newProject(accountA);
    const id = await readyTask(accountA);
    await database.withAccount(accountA, (product) =>
      product.updateTable("tasks").set({ project_id: project }).where("id", "=", id).execute(),
    );
    const deleted = await database.withAccount(accountA, (product) =>
      product.deleteFrom("projects").where("id", "=", project).executeTakeFirst(),
    );
    expect(Number(deleted.numDeletedRows)).toBe(1);

    const task = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["id", "state", "project_id"])
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(task).toEqual({ id, state: "ready", project_id: null });
  });
});

describe("AC-006.15 the database keeps each account's reset to itself", () => {
  const at = new Date("2026-12-13T13:00:00Z");

  async function newReset(accountId: string): Promise<string> {
    const id = randomUUID();
    await real
      .as("owner")
      .insertInto("resets")
      .values({
        id,
        account_id: accountId,
        started_at: at,
        results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
        finished_at: null,
        week_starts_on: null,
      })
      .execute();
    return id;
  }

  test("another account's reset is not found, and answering it changes nothing", async () => {
    const theirs = await newReset(accountB);
    const seen = await database.withAccount(accountA, (product) =>
      product.selectFrom("resets").selectAll().where("id", "=", theirs).execute(),
    );
    expect(seen).toEqual([]);

    const changed = await database.withAccount(accountA, (product) =>
      product
        .updateTable("resets")
        .set({ results: ["clear", "clear", "clear", "clear", "clear"] })
        .where("id", "=", theirs)
        .executeTakeFirst(),
    );
    expect(Number(changed.numUpdatedRows)).toBe(0);

    const row = await real
      .as("owner")
      .selectFrom("resets")
      .select("results")
      .where("id", "=", theirs)
      .executeTakeFirstOrThrow();
    expect(row.results).toEqual(["to_do", "to_do", "to_do", "to_do", "to_do"]);
  });

  test("creating a reset under another account changes nothing", async () => {
    await expect(
      database.withAccount(accountA, (product) =>
        product
          .insertInto("resets")
          .values({
            id: randomUUID(),
            account_id: accountB,
            started_at: at,
            results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
            finished_at: null,
            week_starts_on: null,
          })
          .execute(),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  test("another account's items and settings are invisible too", async () => {
    const theirs = await newReset(accountB);
    await real
      .as("owner")
      .insertInto("reset_settings")
      .values({
        account_id: accountB,
        first_week_starts_on: "2026-12-13",
        dismissed_week_starts_on: null,
      })
      .execute();

    const mine = await database.withAccount(accountA, (product) =>
      product.selectFrom("resets").select("id").execute(),
    );
    expect(mine.map((row) => row.id)).not.toContain(theirs);

    const items = await database.withAccount(accountA, (product) =>
      product.selectFrom("reset_items").selectAll().execute(),
    );
    expect(items).toEqual([]);
    const settings = await database.withAccount(accountA, (product) =>
      product.selectFrom("reset_settings").selectAll().execute(),
    );
    expect(settings).toEqual([]);
  });

  test("deleting an account takes its resets, items and settings with it", async () => {
    const accountId = randomUUID();
    const owner = real.as("owner");
    await owner
      .insertInto("accounts")
      .values({
        id: accountId,
        email: "reset-gone@example.com",
        email_key: "reset-gone@example.com",
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "UTC",
        created_at: at,
        updated_at: at,
      })
      .execute();
    const resetId = randomUUID();
    await owner
      .insertInto("resets")
      .values({
        id: resetId,
        account_id: accountId,
        started_at: at,
        results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
        finished_at: null,
        week_starts_on: null,
      })
      .execute();
    const taskId = randomUUID();
    await owner
      .insertInto("tasks")
      .values({
        id: taskId,
        account_id: accountId,
        words: "A task in a reset",
        note: "",
        state: "later",
        trashed_with_project: false,
        created_at: at,
        updated_at: at,
      })
      .execute();
    await owner
      .insertInto("reset_items")
      .values({
        account_id: accountId,
        reset_id: resetId,
        step: 4,
        position: 0,
        task_id: taskId,
        project_id: null,
        answered_at: null,
      })
      .execute();
    await owner
      .insertInto("reset_settings")
      .values({ account_id: accountId, first_week_starts_on: null, dismissed_week_starts_on: null })
      .execute();

    await owner.deleteFrom("accounts").where("id", "=", accountId).execute();

    expect(
      await owner.selectFrom("resets").select("id").where("id", "=", resetId).execute(),
    ).toEqual([]);
    expect(
      await owner
        .selectFrom("reset_items")
        .select("position")
        .where("reset_id", "=", resetId)
        .execute(),
    ).toEqual([]);
    expect(
      await owner
        .selectFrom("reset_settings")
        .select("account_id")
        .where("account_id", "=", accountId)
        .execute(),
    ).toEqual([]);
  });
});

describe("AC-009.13 the database keeps places and reset day changes apart", () => {
  const at = new Date("2026-12-15T10:00:00Z");

  test("another account's place can't be read, renamed or deleted", async () => {
    const seen = await database.withAccount(accountA, (product) =>
      product.selectFrom("places").select("id").where("id", "=", placeB).execute(),
    );
    expect(seen).toEqual([]);

    const updated = await database.withAccount(accountA, (product) =>
      product
        .updateTable("places")
        .set({ name: "Stolen", updated_at: at })
        .where("id", "=", placeB)
        .executeTakeFirst(),
    );
    expect(Number(updated.numUpdatedRows)).toBe(0);

    const deleted = await database.withAccount(accountA, (product) =>
      product.deleteFrom("places").where("id", "=", placeB).executeTakeFirst(),
    );
    expect(Number(deleted.numDeletedRows)).toBe(0);

    await expect(
      database.withAccount(accountA, (product) =>
        product
          .insertInto("places")
          .values({
            id: randomUUID(),
            account_id: accountB,
            name: "Slipped",
            colour: "pink",
            position: 9,
            is_anywhere: false,
            created_at: at,
            updated_at: at,
          })
          .execute(),
      ),
    ).rejects.toThrow(/row-level security/);

    const intact = await real
      .as("owner")
      .selectFrom("places")
      .select("name")
      .where("id", "=", placeB)
      .executeTakeFirstOrThrow();
    expect(intact.name).toBe("Computer");
  });

  test("another account's reset day changes are invisible and can't be written or deleted", async () => {
    await real
      .as("owner")
      .insertInto("reset_day_changes")
      .values({
        account_id: accountB,
        starts_on: "2026-12-21",
        day: 1,
        stretched_from: "2026-12-13",
        created_at: at,
      })
      .execute();

    const seen = await database.withAccount(accountA, (product) =>
      product.selectFrom("reset_day_changes").selectAll().execute(),
    );
    expect(seen).toEqual([]);

    const hidden = await real.as("product").selectFrom("reset_day_changes").selectAll().execute();
    expect(hidden).toEqual([]);

    const deleted = await database.withAccount(accountA, (product) =>
      product
        .deleteFrom("reset_day_changes")
        .where("starts_on", "=", "2026-12-21")
        .executeTakeFirst(),
    );
    expect(Number(deleted.numDeletedRows)).toBe(0);

    await expect(
      database.withAccount(accountA, (product) =>
        product
          .insertInto("reset_day_changes")
          .values({
            account_id: accountB,
            starts_on: "2026-12-28",
            day: 1,
            stretched_from: "2026-12-21",
            created_at: at,
          })
          .execute(),
      ),
    ).rejects.toThrow(/row-level security/);

    const intact = await real
      .as("owner")
      .selectFrom("reset_day_changes")
      .select(["starts_on", "day"])
      .where("account_id", "=", accountB)
      .execute();
    expect(intact).toEqual([{ starts_on: "2026-12-21", day: 1 }]);
  });
});
