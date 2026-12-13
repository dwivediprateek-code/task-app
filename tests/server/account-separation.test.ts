import { randomUUID } from "node:crypto";
import { sql } from "kysely";
import { afterAll, beforeAll, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

let real: TestDatabase;
let database: Database;
let accountA: string;
let accountB: string;
let taskA: string;
let taskB: string;

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
  accountA = randomUUID();
  accountB = randomUUID();
  taskA = randomUUID();
  taskB = randomUUID();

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
