import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import type { TaskState } from "../../src/server/db/tables.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const cookieName = "__Host-taskapp-preview";
const day = 24 * 60 * 60 * 1000;

let real: TestDatabase;
let database: Database;
let server: Awaited<ReturnType<typeof buildServer>>;
const clock = new Date("2026-12-13T12:00:00Z");

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
  server = await buildServer({
    database,
    config: { ...real.config, APP_ORIGINS: [origin] },
    now: () => clock,
    passwordCost: 4,
  });
});
afterAll(async () => {
  await server.close();
  await database.close();
  await real.drop();
});

type Browser = { token: string; accountId: string };

async function newAccount(email: string, timeZone = "UTC"): Promise<Browser> {
  const response = await server.inject({
    method: "POST",
    url: "/api/accounts",
    headers: { origin },
    payload: { email, password: "correct horse", timeZone },
  });
  expect(response.statusCode).toBe(201);
  const accountId = response.json().account.id as string;
  const token = response.cookies.find(({ name }) => name === cookieName)?.value;
  if (!token) throw new Error("sign-up sent no cookie");
  return { token, accountId };
}

function headersOf(browser: Browser): Record<string, string> {
  return { origin, cookie: `${cookieName}=${browser.token}`, "taskapp-account": browser.accountId };
}

async function insertTask(
  browser: Browser,
  values: {
    words: string;
    state: TaskState;
    created_at?: Date;
    ready_since?: Date | null;
    done_at?: Date | null;
    with_whom?: string | null;
    handed_over_on?: string | null;
    state_before_trash?: TaskState | null;
    trashed_at?: Date | null;
    place_id?: string | null;
  },
): Promise<string> {
  const id = randomUUID();
  const at = values.created_at ?? clock;
  await real
    .as("owner")
    .insertInto("tasks")
    .values({
      id,
      account_id: browser.accountId,
      words: values.words,
      note: "",
      state: values.state,
      place_id: values.place_id ?? null,
      ready_since: values.ready_since ?? null,
      done_at: values.done_at ?? null,
      last_change_id: null,
      words_before_sort: null,
      note_before_sort: null,
      with_whom: values.with_whom ?? null,
      handed_over_on: values.handed_over_on ?? null,
      state_before_trash: values.state_before_trash ?? null,
      trashed_at: values.trashed_at ?? null,
      created_at: at,
      updated_at: at,
    })
    .execute();
  return id;
}

async function list(browser: Browser, state: string) {
  return server.inject({
    method: "GET",
    url: `/api/tasks?state=${state}`,
    headers: headersOf(browser),
  });
}

describe("AC-003.4 to AC-003.7 the lists' order and fields", () => {
  test("With others is longest waiting first", async () => {
    const browser = await newAccount("with-order@example.com");
    const older = await insertTask(browser, {
      words: "Waiting longest",
      state: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-10",
    });
    const newer = await insertTask(browser, {
      words: "Waiting less",
      state: "with_others",
      with_whom: "Alex",
      handed_over_on: "2026-12-12",
    });
    const sameDayLater = await insertTask(browser, {
      words: "Same day, caught later",
      state: "with_others",
      with_whom: "Jo",
      handed_over_on: "2026-12-10",
      created_at: new Date("2026-12-13T13:00:00Z"),
    });

    const response = await list(browser, "with_others");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        id: older,
        words: "Waiting longest",
        placeId: null,
        withWhom: "Sam",
        handedOverOn: "2026-12-10",
        doneAt: null,
        trashedAt: null,
        daysLeft: null,
      },
      {
        id: sameDayLater,
        words: "Same day, caught later",
        placeId: null,
        withWhom: "Jo",
        handedOverOn: "2026-12-10",
        doneAt: null,
        trashedAt: null,
        daysLeft: null,
      },
      {
        id: newer,
        words: "Waiting less",
        placeId: null,
        withWhom: "Alex",
        handedOverOn: "2026-12-12",
        doneAt: null,
        trashedAt: null,
        daysLeft: null,
      },
    ]);
  });

  test("Later is newest caught first", async () => {
    const browser = await newAccount("later-order@example.com");
    const older = await insertTask(browser, {
      words: "Caught first",
      state: "later",
      created_at: new Date("2026-12-13T09:00:00Z"),
    });
    const newest = await insertTask(browser, {
      words: "Caught last",
      state: "later",
      created_at: new Date("2026-12-13T11:00:00Z"),
    });
    const middle = await insertTask(browser, {
      words: "Caught between",
      state: "later",
      created_at: new Date("2026-12-13T10:00:00Z"),
    });
    const response = await list(browser, "later");
    expect(response.statusCode).toBe(200);
    expect(response.json().map((task: { id: string }) => task.id)).toEqual([newest, middle, older]);
  });

  test("Done is the last 90 local days, newest first", async () => {
    const browser = await newAccount("done-days@example.com");
    const firstDay = await insertTask(browser, {
      words: "On the first day",
      state: "done",
      done_at: new Date("2026-09-15T00:00:00Z"),
    });
    const outside = await insertTask(browser, {
      words: "One moment too old",
      state: "done",
      done_at: new Date("2026-09-14T23:59:59Z"),
    });
    const recent = await insertTask(browser, {
      words: "Yesterday",
      state: "done",
      done_at: new Date("2026-12-12T12:00:00Z"),
    });
    const response = await list(browser, "done");
    expect(response.statusCode).toBe(200);
    expect(response.json().map((task: { id: string }) => task.id)).toEqual([recent, firstDay]);
    expect(response.json().map((task: { id: string }) => task.id)).not.toContain(outside);
  });

  test("Done uses the account's own day at the edge", async () => {
    const browser = await newAccount("done-kiritimati@example.com", "Pacific/Kiritimati");
    const inside = await insertTask(browser, {
      words: "Inside the local day",
      state: "done",
      done_at: new Date("2026-09-15T10:00:00Z"),
    });
    const outside = await insertTask(browser, {
      words: "Before the local day",
      state: "done",
      done_at: new Date("2026-09-15T09:59:59Z"),
    });
    const response = await list(browser, "done");
    const ids = response.json().map((task: { id: string }) => task.id);
    expect(ids).toContain(inside);
    expect(ids).not.toContain(outside);
  });

  test("Trash is the last 30 exact days with days left", async () => {
    const browser = await newAccount("trash-days@example.com");
    const nearly = await insertTask(browser, {
      words: "Nearly gone",
      state: "trashed",
      state_before_trash: "later",
      trashed_at: new Date(clock.getTime() - 29.5 * day),
    });
    const gone = await insertTask(browser, {
      words: "Exactly gone",
      state: "trashed",
      state_before_trash: "later",
      trashed_at: new Date(clock.getTime() - 30 * day),
    });
    const fresh = await insertTask(browser, {
      words: "Just deleted",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: new Date(clock.getTime() - 1.2 * day),
    });
    const response = await list(browser, "trashed");
    expect(response.statusCode).toBe(200);
    expect(
      response.json().map((task: { id: string; daysLeft: number }) => [task.id, task.daysLeft]),
    ).toEqual([
      [fresh, 29],
      [nearly, 1],
    ]);
    expect(response.json().map((task: { id: string }) => task.id)).not.toContain(gone);
  });

  test("counts use the same cut-offs and match the lists", async () => {
    const browser = await newAccount("counts@example.com");
    await insertTask(browser, { words: "A loose end", state: "unsorted" });
    await insertTask(browser, {
      words: "With Sam",
      state: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-12",
    });
    await insertTask(browser, { words: "Later", state: "later" });
    await insertTask(browser, {
      words: "Done today",
      state: "done",
      done_at: new Date("2026-12-13T10:00:00Z"),
    });
    await insertTask(browser, {
      words: "Done too old",
      state: "done",
      done_at: new Date("2026-01-01T00:00:00Z"),
    });
    await insertTask(browser, {
      words: "In the bin",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: new Date(clock.getTime() - day),
    });
    await insertTask(browser, {
      words: "Bin too old",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: new Date(clock.getTime() - 31 * day),
    });

    const counts = await server.inject({
      method: "GET",
      url: "/api/tasks/counts",
      headers: headersOf(browser),
    });
    expect(counts.statusCode).toBe(200);
    expect(counts.json()).toEqual({ unsorted: 1, withOthers: 1, later: 1, done: 1, trashed: 1 });
  });

  test("a second account's lists and counts are empty", async () => {
    const mine = await newAccount("lists-mine@example.com");
    await insertTask(mine, {
      words: "Mine",
      state: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-12",
    });
    const theirs = await newAccount("lists-theirs@example.com");
    for (const state of ["with_others", "later", "done", "trashed"]) {
      expect((await list(theirs, state)).json()).toEqual([]);
    }
    const counts = await server.inject({
      method: "GET",
      url: "/api/tasks/counts",
      headers: headersOf(theirs),
    });
    expect(counts.json()).toEqual({ unsorted: 0, withOthers: 0, later: 0, done: 0, trashed: 0 });
  });
});
