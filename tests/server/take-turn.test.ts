import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { takeTurn } from "../../src/server/db/take-turn.ts";
import { lockTask } from "../../src/server/features/tasks/change.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

let real: TestDatabase;
let database: Database;
let accountA: string;
let accountB: string;

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
  accountA = randomUUID();
  accountB = randomUUID();
  const now = new Date("2026-12-13T09:00:00Z");
  await real
    .as("owner")
    .insertInto("accounts")
    .values(
      [accountA, accountB].map((id, index) => ({
        id,
        email: `person${index}@example.com`,
        email_key: `person${index}@example.com`,
        password_hash: "scrypt$17$8$1$a$b",
        time_zone: "UTC",
        created_at: now,
        updated_at: now,
      })),
    )
    .execute();
});

afterAll(async () => {
  await database.close();
  await real.drop();
});

function aTurnHeld() {
  let release!: () => void;
  let locked!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const hasLock = new Promise<void>((resolve) => {
    locked = resolve;
  });
  return { held, hasLock, release, locked };
}

test("AC-004.12 two changes in one account take turns, and another account doesn't wait", async () => {
  const turn = aTurnHeld();
  const first = database.withAccount(accountA, async (product) => {
    await takeTurn(product);
    turn.locked();
    await turn.held;
  });
  await turn.hasLock;

  let secondDone = false;
  const second = database.withAccount(accountA, async (product) => {
    await takeTurn(product);
    secondDone = true;
    return "second";
  });
  const other = database.withAccount(accountB, async (product) => {
    await takeTurn(product);
    return "other";
  });

  expect(await other).toBe("other");
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(secondDone).toBe(false);

  turn.release();
  await first;
  expect(await second).toBe("second");
});

test("AC-004.12 locking a task takes the account's turn too", async () => {
  const turn = aTurnHeld();
  const first = database.withAccount(accountA, async (product) => {
    await takeTurn(product);
    turn.locked();
    await turn.held;
  });
  await turn.hasLock;

  let locked = false;
  const second = database.withAccount(accountA, async (product) => {
    await lockTask(product, randomUUID());
    locked = true;
  });

  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(locked).toBe(false);

  turn.release();
  await first;
  await second;
  expect(locked).toBe(true);
});
