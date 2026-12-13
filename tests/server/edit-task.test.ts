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
let clock = new Date("2026-12-13T12:00:00Z");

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

function placeOf(browser: Browser, index: number): string {
  return browser.places[index] as string;
}

function headersOf(browser: Browser): Record<string, string> {
  return { origin, cookie: `${cookieName}=${browser.token}`, "taskapp-account": browser.accountId };
}

async function catchHere(browser: Browser, words: string, note = ""): Promise<string> {
  const id = uuidv7();
  const response = await server.inject({
    method: "POST",
    url: "/api/tasks",
    headers: headersOf(browser),
    payload: { id, words, note },
  });
  expect(response.statusCode).toBe(201);
  return id;
}

async function readyHere(browser: Browser, words: string, place = 0): Promise<string> {
  const id = await catchHere(browser, words);
  const response = await server.inject({
    method: "POST",
    url: `/api/tasks/${id}/sort`,
    headers: headersOf(browser),
    payload: { changeId: uuidv7(), words, placeId: placeOf(browser, place) },
  });
  expect(response.statusCode).toBe(200);
  return id;
}

function editHere(
  browser: Browser,
  id: string,
  body: { changeId?: string; words?: string; note?: string; placeId?: string | null },
) {
  return server.inject({
    method: "PATCH",
    url: `/api/tasks/${id}`,
    headers: headersOf(browser),
    payload: {
      changeId: body.changeId ?? uuidv7(),
      ...(body.words === undefined ? {} : { words: body.words }),
      ...(body.note === undefined ? {} : { note: body.note }),
      ...(body.placeId === undefined ? {} : { placeId: body.placeId }),
    },
  });
}

function getHere(browser: Browser, id: string) {
  return server.inject({ method: "GET", url: `/api/tasks/${id}`, headers: headersOf(browser) });
}

describe("AC-003.8 opening a task", () => {
  test("the details hold the whole task", async () => {
    const browser = await newAccount("details@example.com");
    const id = await readyHere(browser, "Read the whole task", 3);
    const response = await getHere(browser, id);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      id,
      words: "Read the whole task",
      note: "",
      state: "ready",
      placeId: placeOf(browser, 3),
      withWhom: null,
      handedOverOn: null,
      doneAt: null,
      trashedAt: null,
    });
    expect(response.json().readySince).toBeTypeOf("string");
    expect(response.json().lastChangeId).toBeTypeOf("string");
  });

  test("a missing or another account's task is not found", async () => {
    const mine = await newAccount("details-mine@example.com");
    const theirs = await newAccount("details-theirs@example.com");
    const theirTask = await readyHere(theirs, "Theirs");
    expect((await getHere(mine, theirTask)).statusCode).toBe(404);
    expect((await getHere(mine, uuidv7())).statusCode).toBe(404);
    expect((await getHere(mine, "not-a-uuid")).statusCode).toBe(404);
  });
});

describe("AC-003.8 editing fields", () => {
  test("only the words change, and an earlier card undo is used up", async () => {
    const browser = await newAccount("edit-words@example.com");
    const id = await readyHere(browser, "Old words");
    const before = (await getHere(browser, id)).json();
    const response = await editHere(browser, id, { words: "  New words  " });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ words: "New words", note: "", state: "ready" });
    expect(response.json().lastChangeId).not.toBe(before.lastChangeId);

    const undo = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/undo-card`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: before.lastChangeId },
    });
    expect(undo.statusCode).toBe(409);
  });

  test("only the note changes, including line breaks", async () => {
    const browser = await newAccount("edit-note@example.com");
    const id = await readyHere(browser, "Keep my words");
    const response = await editHere(browser, id, { note: "first\nsecond https://example.com" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      words: "Keep my words",
      note: "first\nsecond https://example.com",
    });
  });

  test("the place can change and be cleared where the state allows", async () => {
    const browser = await newAccount("edit-place@example.com");
    const ready = await readyHere(browser, "Move my place", 0);
    expect((await editHere(browser, ready, { placeId: placeOf(browser, 2) })).json().placeId).toBe(
      placeOf(browser, 2),
    );
    const cleared = await editHere(browser, ready, { placeId: null });
    expect(cleared.statusCode).toBe(422);
    expect(cleared.json()).toEqual({ code: "invalid", fields: { placeId: "missing" } });

    const later = await catchHere(browser, "A later one");
    await server.inject({
      method: "POST",
      url: `/api/tasks/${later}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), to: "later", placeId: placeOf(browser, 1) },
    });
    expect((await editHere(browser, later, { placeId: null })).statusCode).toBe(200);

    const someone = await catchHere(browser, "With someone");
    await server.inject({
      method: "POST",
      url: `/api/tasks/${someone}/sort`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), words: "With someone", withWhom: "Sam" },
    });
    const notAllowed = await editHere(browser, someone, { placeId: placeOf(browser, 0) });
    expect(notAllowed.statusCode).toBe(422);
    expect(notAllowed.json()).toEqual({ code: "invalid", fields: { placeId: "not_allowed" } });
  });

  test("a missing place, over-long words and an over-long note are refused", async () => {
    const browser = await newAccount("edit-limits@example.com");
    const id = await readyHere(browser, "Limits");
    expect((await editHere(browser, id, { words: "   " })).json()).toEqual({
      code: "invalid",
      fields: { words: "missing" },
    });
    expect((await editHere(browser, id, { words: "a".repeat(501) })).json()).toEqual({
      code: "invalid",
      fields: { words: "too_long" },
    });
    expect((await editHere(browser, id, { note: "n".repeat(10_001) })).json()).toEqual({
      code: "invalid",
      fields: { note: "too_long" },
    });
    expect((await editHere(browser, id, { placeId: uuidv7() })).statusCode).toBe(404);
    expect((await getHere(browser, id)).json()).toMatchObject({
      words: "Limits",
      note: "",
      placeId: placeOf(browser, 0),
    });
  });
});

describe("AC-003.8 two devices and repeats", () => {
  test("two devices changing different fields keep both", async () => {
    const browser = await newAccount("edit-two@example.com");
    const id = await catchHere(browser, "Old words", "old note");
    // Two devices send at once, each carrying only its own field.
    const [words, note] = await Promise.all([
      editHere(browser, id, { words: "New words" }),
      editHere(browser, id, { note: "new note" }),
    ]);
    expect(words.statusCode).toBe(200);
    expect(note.statusCode).toBe(200);
    expect((await getHere(browser, id)).json()).toMatchObject({
      words: "New words",
      note: "new note",
    });
  });

  test("the same field takes the last save, and a repeat does nothing", async () => {
    const browser = await newAccount("edit-last@example.com");
    const id = await readyHere(browser, "Last wins");
    await editHere(browser, id, { note: "first" });
    await editHere(browser, id, { note: "second" });
    expect((await getHere(browser, id)).json().note).toBe("second");

    const changeId = uuidv7();
    await editHere(browser, id, { changeId, note: "third" });
    const after = (await getHere(browser, id)).json();
    clock = new Date("2026-12-13T12:00:05Z");
    await editHere(browser, id, { changeId, note: "fourth" });
    expect((await getHere(browser, id)).json()).toMatchObject({
      note: "third",
      lastChangeId: after.lastChangeId,
    });
  });

  test("another account cannot edit it", async () => {
    const mine = await newAccount("edit-mine@example.com");
    const theirs = await newAccount("edit-theirs@example.com");
    const id = await readyHere(theirs, "Theirs");
    expect((await editHere(mine, id, { words: "Slipped in" })).statusCode).toBe(404);
    expect((await getHere(theirs, id)).json().words).toBe("Theirs");
  });
});
