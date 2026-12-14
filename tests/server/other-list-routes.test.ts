import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const cookieName = "__Host-taskapp-preview";

let real: TestDatabase;
let database: Database;
let server: Awaited<ReturnType<typeof buildServer>>;
let clock = new Date("2026-12-13T09:00:00Z");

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

type Browser = { token: string; accountId: string; places: string[] };

async function newAccount(email: string): Promise<Browser> {
  const response = await server.inject({
    method: "POST",
    url: "/api/accounts",
    headers: { origin },
    payload: { email, password: "correct horse", timeZone: "UTC" },
  });
  expect(response.statusCode).toBe(201);
  const accountId = response.json().account.id as string;
  const token = response.cookies.find(({ name }) => name === cookieName)?.value;
  if (!token) throw new Error("sign-up sent no cookie");
  const places = await real
    .as("owner")
    .selectFrom("places")
    .select("id")
    .where("account_id", "=", accountId)
    .orderBy("position")
    .execute();
  return { token, accountId, places: places.map((place) => place.id) };
}

function headersOf(browser: Browser): Record<string, string> {
  return { origin, cookie: `${cookieName}=${browser.token}`, "taskapp-account": browser.accountId };
}

async function catchHere(
  browser: Browser,
  thought: { id?: string; words: string; note?: string },
): Promise<string> {
  const id = thought.id ?? uuidv7();
  const response = await server.inject({
    method: "POST",
    url: "/api/tasks",
    headers: headersOf(browser),
    payload: { id, words: thought.words, note: thought.note ?? "" },
  });
  expect(response.statusCode).toBe(201);
  return id;
}

function sortHere(
  browser: Browser,
  id: string,
  body: { changeId?: string; words: string; placeId?: string; withWhom?: string },
) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/sort`,
    headers: headersOf(browser),
    payload: {
      changeId: body.changeId ?? uuidv7(),
      words: body.words,
      ...(body.placeId === undefined ? {} : { placeId: body.placeId }),
      ...(body.withWhom === undefined ? {} : { withWhom: body.withWhom }),
    },
  });
}

function moveHere(
  browser: Browser,
  id: string,
  body: {
    changeId?: string;
    to: "later" | "done" | "trashed";
    words?: string;
    placeId?: string;
    withWhom?: string;
  },
) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/move`,
    headers: headersOf(browser),
    payload: {
      changeId: body.changeId ?? uuidv7(),
      to: body.to,
      ...(body.words === undefined ? {} : { words: body.words }),
      ...(body.placeId === undefined ? {} : { placeId: body.placeId }),
      ...(body.withWhom === undefined ? {} : { withWhom: body.withWhom }),
    },
  });
}

function undoHere(browser: Browser, id: string, body: { changeId?: string; undoes: string }) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/undo-card`,
    headers: headersOf(browser),
    payload: { changeId: body.changeId ?? uuidv7(), undoes: body.undoes },
  });
}

async function taskInDatabase(id: string) {
  return real
    .as("owner")
    .selectFrom("tasks")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
}

describe("AC-003.1 someone else has it", () => {
  test("filing with a name goes to With others with today's day and no place", async () => {
    const browser = await newAccount("someone@example.com");
    const id = await catchHere(browser, { words: "Call the bank", note: "about the fee" });

    clock = new Date("2026-12-13T09:00:00Z");
    const response = await sortHere(browser, id, {
      words: "Waiting for the bank",
      withWhom: "Sam",
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      state: "with_others",
      id,
      words: "Waiting for the bank",
      placeId: null,
      readySince: null,
      withWhom: "Sam",
      handedOverOn: "2026-12-13",
      projectId: null,
      projectName: null,
      dueOn: null,
      bringBackOn: null,
    });

    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "with_others",
      words: "Waiting for the bank",
      note: "Call the bank\n\nabout the fee",
      place_id: null,
      with_whom: "Sam",
      handed_over_on: "2026-12-13",
      words_before_sort: "Call the bank",
      note_before_sort: "about the fee",
    });
  });

  test("a missing or too-long name is refused and saves nothing", async () => {
    const browser = await newAccount("name@example.com");
    const id = await catchHere(browser, { words: "Waiting" });
    const missing = await sortHere(browser, id, { words: "Waiting", withWhom: "  " });
    expect(missing.statusCode).toBe(422);
    expect(missing.json()).toEqual({ code: "invalid", fields: { withWhom: "missing" } });

    const long = await sortHere(browser, id, { words: "Waiting", withWhom: "n".repeat(61) });
    expect(long.statusCode).toBe(422);
    expect(long.json()).toEqual({ code: "invalid", fields: { withWhom: "too_long" } });
    expect((await taskInDatabase(id)).state).toBe("unsorted");
  });

  test("a second sort with another change is already sorted", async () => {
    const browser = await newAccount("with-twice@example.com");
    const id = await catchHere(browser, { words: "Already handed over" });
    await sortHere(browser, id, { words: "Already handed over", withWhom: "Sam" });
    const again = await sortHere(browser, id, { words: "Changed", withWhom: "Alex" });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ code: "already_sorted" });
  });
});

describe("AC-003.2 and AC-003.3 the quick actions and their undo", () => {
  test("Later keeps the first step, note and place", async () => {
    const browser = await newAccount("later-move@example.com");
    const id = await catchHere(browser, { words: "Old words", note: "old note" });
    const response = await moveHere(browser, id, {
      to: "later",
      words: "New words",
      placeId: browser.places[2] as string,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      state: "later",
      words: "New words",
      placeId: browser.places[2],
    });
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "later",
      words: "New words",
      note: "Old words\n\nold note",
      place_id: browser.places[2],
      with_whom: null,
      words_before_sort: "Old words",
      note_before_sort: "old note",
    });
  });

  test("an emptied first step uses the original words", async () => {
    const browser = await newAccount("empty-first@example.com");
    const id = await catchHere(browser, { words: "Keep these words" });
    const response = await moveHere(browser, id, { to: "later", words: "   " });
    expect(response.statusCode).toBe(200);
    expect(response.json().words).toBe("Keep these words");
  });

  test("Already done keeps the place, the name and its day", async () => {
    const browser = await newAccount("done-someone@example.com");
    const id = await catchHere(browser, { words: "Handed over and done" });
    const response = await moveHere(browser, id, {
      to: "done",
      words: "Handed over and done",
      withWhom: "Alex",
      placeId: browser.places[0] as string,
    });
    expect(response.statusCode).toBe(200);
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "done",
      place_id: browser.places[0],
      with_whom: "Alex",
      handed_over_on: "2026-12-13",
    });
    expect(task.done_at).toEqual(clock);
  });

  test("Delete keeps the original loose end and remembers where it came from", async () => {
    const browser = await newAccount("delete-move@example.com");
    const id = await catchHere(browser, { words: "Throw me away" });
    const response = await moveHere(browser, id, { to: "trashed", words: "Ignored card words" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ state: "trashed", words: "Throw me away" });
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "trashed",
      state_before_trash: "unsorted",
      words: "Throw me away",
      words_before_sort: "Throw me away",
    });
    expect(task.trashed_at).toEqual(clock);
  });

  test("the same move twice changes nothing", async () => {
    const browser = await newAccount("move-twice@example.com");
    const id = await catchHere(browser, { words: "Once" });
    const changeId = uuidv7();
    await moveHere(browser, id, { changeId, to: "later" });
    const first = await taskInDatabase(id);
    clock = new Date("2026-12-13T09:00:05Z");
    expect((await moveHere(browser, id, { changeId, to: "later" })).statusCode).toBe(200);
    expect((await taskInDatabase(id)).updated_at).toEqual(first.updated_at);
  });

  test.each(["later", "done", "trashed"] as const)(
    "undo puts a %s move back exactly",
    async (to) => {
      const browser = await newAccount(`undo-${to}@example.com`);
      clock = new Date("2026-12-13T09:00:00Z");
      const id = await catchHere(browser, { words: "Original", note: "note" });
      const createdAt = (await taskInDatabase(id)).created_at;
      const changeId = uuidv7();
      await moveHere(browser, id, { changeId, to, words: "Changed" });
      const response = await undoHere(browser, id, { undoes: changeId });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        id,
        words: "Original",
        project: null,
        projectKept: false,
      });
      const task = await taskInDatabase(id);
      expect(task).toMatchObject({
        state: "unsorted",
        words: "Original",
        note: "note",
        place_id: null,
        ready_since: null,
        done_at: null,
        with_whom: null,
        handed_over_on: null,
        state_before_trash: null,
        trashed_at: null,
      });
      expect(task.created_at).toEqual(createdAt);
    },
  );

  test("undo also covers a sort with someone else", async () => {
    const browser = await newAccount("undo-someone@example.com");
    const id = await catchHere(browser, { words: "Handed over" });
    const changeId = uuidv7();
    await sortHere(browser, id, { changeId, words: "Handed over", withWhom: "Sam" });
    expect((await undoHere(browser, id, { undoes: changeId })).statusCode).toBe(200);
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({ state: "unsorted", with_whom: null, handed_over_on: null });
  });

  test("a task moved since makes undo say changed", async () => {
    const browser = await newAccount("undo-changed-move@example.com");
    const id = await catchHere(browser, { words: "Mine" });
    const changeId = uuidv7();
    await moveHere(browser, id, { changeId, to: "later" });
    await real
      .as("owner")
      .updateTable("tasks")
      .set({ last_change_id: uuidv7() })
      .where("id", "=", id)
      .execute();
    const response = await undoHere(browser, id, { undoes: changeId });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ code: "changed" });
  });

  test("a move to the same state is refused", async () => {
    const browser = await newAccount("move-wrong@example.com");
    const id = await catchHere(browser, { words: "Later already" });
    await moveHere(browser, id, { to: "later" });
    const again = await moveHere(browser, id, { to: "later" });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ code: "wrong_state" });
  });
});

describe("AC-003.1 to AC-003.3 nobody reaches anyone else's task or place", () => {
  test("a second account gets the same not found, and nothing changes", async () => {
    const mine = await newAccount("cards-mine@example.com");
    const theirs = await newAccount("cards-theirs@example.com");
    const theirTask = await catchHere(theirs, { words: "Their loose end" });
    expect((await moveHere(mine, theirTask, { to: "later" })).statusCode).toBe(404);
    expect(
      (await sortHere(mine, theirTask, { words: "Slipped", withWhom: "Sam" })).statusCode,
    ).toBe(404);
    expect((await undoHere(mine, theirTask, { undoes: uuidv7() })).statusCode).toBe(404);

    const myTask = await catchHere(mine, { words: "Mine" });
    const theirPlace = await moveHere(mine, myTask, {
      to: "later",
      placeId: theirs.places[0] as string,
    });
    expect(theirPlace.statusCode).toBe(404);
    expect(theirPlace.json()).toEqual({ code: "place_not_found" });

    const untouched = await taskInDatabase(myTask);
    expect(untouched.state).toBe("unsorted");
    expect((await taskInDatabase(theirTask)).state).toBe("unsorted");
  });
});
