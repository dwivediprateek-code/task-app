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
        created_at: now,
        updated_at: now,
      },
      {
        id: taskB,
        account_id: accountB,
        words: "B's thought",
        note: "",
        state: "unsorted",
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
