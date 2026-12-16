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

type Browser = { token: string; accountId: string };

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
  return { token, accountId };
}

function headersOf(browser: Browser): Record<string, string> {
  return { origin, cookie: `${cookieName}=${browser.token}`, "taskapp-account": browser.accountId };
}

function catchHere(browser: Browser, thought: { id?: string; words: string; note?: string }) {
  return server.inject({
    method: "POST",
    url: "/api/tasks",
    headers: headersOf(browser),
    payload: {
      id: thought.id ?? uuidv7(),
      words: thought.words,
      ...(thought.note ? { note: thought.note } : {}),
    },
  });
}

function listHere(browser: Browser) {
  return server.inject({
    method: "GET",
    url: "/api/tasks?state=unsorted",
    headers: headersOf(browser),
  });
}

describe("AC-001.5 catching a thought", () => {
  test("answers 201 and lists it newest received first", async () => {
    const browser = await newAccount("catch@example.com");

    clock = new Date("2026-12-13T09:00:00Z");
    const first = await catchHere(browser, { words: "First thought" });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toEqual({
      id: first.json().id,
      words: "First thought",
      hasNote: false,
    });

    clock = new Date("2026-12-13T09:00:01Z");
    const second = await catchHere(browser, { words: "Second thought", note: "a detail" });
    expect(second.statusCode).toBe(201);
    expect(second.json().hasNote).toBe(true);

    const list = await listHere(browser);
    expect(list.statusCode).toBe(200);
    expect(list.json().map((task: { words: string }) => task.words)).toEqual([
      "Second thought",
      "First thought",
    ]);
    expect(list.json()[0]).toEqual({
      id: second.json().id,
      words: "Second thought",
      hasNote: true,
    });
  });

  test("spaces around the thought are removed", async () => {
    const browser = await newAccount("spaces@example.com");
    const response = await catchHere(browser, { words: "   call  the  plumber   " });
    expect(response.statusCode).toBe(201);
    expect(response.json().words).toBe("call  the  plumber");
  });

  test("blank words, too much text and a bad ID are refused and create nothing", async () => {
    const browser = await newAccount("limits@example.com");
    const before = (await listHere(browser)).json();

    expect((await catchHere(browser, { words: "   " })).statusCode).toBe(422);
    expect((await catchHere(browser, { words: "a".repeat(501) })).statusCode).toBe(422);
    expect((await catchHere(browser, { words: "fine", note: "n".repeat(10_001) })).statusCode).toBe(
      422,
    );
    expect((await catchHere(browser, { id: "not-a-uuid", words: "fine" })).statusCode).toBe(422);
    const v4 = "018f4f8e-1234-4abc-8def-0123456789ab";
    expect((await catchHere(browser, { id: v4, words: "fine" })).statusCode).toBe(422);

    expect((await listHere(browser)).json()).toEqual(before);
  });

  test("AC-010.10 a thought body sent by an earlier version is still accepted once", async () => {
    const browser = await newAccount("old-body@example.com");
    const id = uuidv7();
    const body = { id, words: "From an older version", note: "old note" };
    const first = await server.inject({
      method: "POST",
      url: "/api/tasks",
      headers: headersOf(browser),
      payload: body,
    });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toEqual({ id, words: "From an older version", hasNote: true });
    const again = await server.inject({
      method: "POST",
      url: "/api/tasks",
      headers: headersOf(browser),
      payload: body,
    });
    expect(again.statusCode).toBe(200);
    expect(again.json().id).toBe(id);
    const list = await listHere(browser);
    expect(list.json().filter((task: { id: string }) => task.id === id)).toHaveLength(1);
  });

  test("the note loads only when the thought is opened", async () => {
    const browser = await newAccount("note@example.com");
    const id = uuidv7();
    await catchHere(browser, { id, words: "Has a note", note: "the long part" });

    const response = await server.inject({
      method: "GET",
      url: `/api/tasks/${id}`,
      headers: headersOf(browser),
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id,
      words: "Has a note",
      note: "the long part",
      state: "unsorted",
      placeId: null,
      withWhom: null,
      handedOverOn: null,
      readySince: null,
      doneAt: null,
      trashedAt: null,
      lastChangeId: null,
      projectId: null,
      projectName: null,
      dueOn: null,
      bringBackOn: null,
    });
  });

  test("a missing or malformed ID in the address is not found", async () => {
    const browser = await newAccount("missing@example.com");
    for (const id of [uuidv7(), "not-a-uuid", "018f4f8e-1234-4abc-8def-0123456789ab"]) {
      const response = await server.inject({
        method: "GET",
        url: `/api/tasks/${id}`,
        headers: headersOf(browser),
      });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ code: "not_found" });
    }
  });

  test("the list needs to be told which state", async () => {
    const browser = await newAccount("state@example.com");
    for (const url of ["/api/tasks", "/api/tasks?state=unknown"]) {
      const response = await server.inject({ method: "GET", url, headers: headersOf(browser) });
      expect(response.statusCode).toBe(422);
    }
    for (const state of ["ready", "done", "later", "with_others", "trashed"]) {
      const response = await server.inject({
        method: "GET",
        url: `/api/tasks?state=${state}`,
        headers: headersOf(browser),
      });
      expect(response.statusCode, state).toBe(200);
      expect(response.json(), state).toEqual([]);
    }
  });
});

describe("AC-001.7 nothing is lost or doubled", () => {
  test("the same ID twice is one task, and the second answer says so", async () => {
    const browser = await newAccount("twice-task@example.com");
    const id = uuidv7();
    const first = await catchHere(browser, { id, words: "Once" });
    const second = await catchHere(browser, { id, words: "Once" });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.json().id).toBe(id);
    expect((await listHere(browser)).json()).toHaveLength(1);
  });

  test("the same ID sent at the same moment still makes one task", async () => {
    const browser = await newAccount("same-moment@example.com");
    const id = uuidv7();
    const answers = await Promise.all([
      catchHere(browser, { id, words: "At once" }),
      catchHere(browser, { id, words: "At once" }),
    ]);
    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([200, 201]);
    const list = (await listHere(browser)).json();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(id);
  });

  test("typing the same words again on purpose makes a second task", async () => {
    const browser = await newAccount("on-purpose@example.com");
    await catchHere(browser, { words: "Buy milk" });
    await catchHere(browser, { words: "Buy milk" });
    expect((await listHere(browser)).json()).toHaveLength(2);
  });
});

describe("AC-001.4 nobody sees anyone else's thoughts", () => {
  test("another account's thought is not found on any route, and nothing changes", async () => {
    const mine = await newAccount("mine@example.com");
    const theirs = await newAccount("theirs@example.com");
    const theirThought = await catchHere(theirs, { words: "Their private thought" });
    const theirId = theirThought.json().id as string;

    // Not in my list.
    expect((await listHere(mine)).json()).toEqual([]);

    // Not by its ID.
    const read = await server.inject({
      method: "GET",
      url: `/api/tasks/${theirId}`,
      headers: headersOf(mine),
    });
    expect(read.statusCode).toBe(404);

    // Not creatable under their ID either.
    const write = await catchHere(mine, { id: theirId, words: "slipped in" });
    expect(write.statusCode).toBe(404);
    expect(write.json()).toEqual({ code: "not_found" });

    // Their thought is exactly as it was.
    const theirList = (await listHere(theirs)).json();
    expect(theirList).toEqual([{ id: theirId, words: "Their private thought", hasNote: false }]);
  });

  test("a page opened for another account is refused on every thought route", async () => {
    const mine = await newAccount("page-mine@example.com");
    const theirs = await newAccount("page-theirs@example.com");
    const id = uuidv7();
    const headers = { ...headersOf(mine), "taskapp-account": theirs.accountId };

    const routes = [
      { method: "GET" as const, url: "/api/tasks?state=unsorted" },
      { method: "GET" as const, url: `/api/tasks/${id}` },
      { method: "POST" as const, url: "/api/tasks" },
      { method: "DELETE" as const, url: "/api/session" },
    ];
    for (const route of routes) {
      const response = await server.inject({
        ...route,
        headers,
        ...(route.method === "POST" ? { payload: { id, words: "not mine to make" } } : {}),
      });
      expect(response.statusCode, route.url).toBe(409);
      expect(response.json()).toEqual({ code: "other_account" });
    }
  });

  test("without a session every thought route is signed out, whatever the page says", async () => {
    const mine = await newAccount("nosession@example.com");
    const id = uuidv7();
    for (const route of [
      { method: "GET" as const, url: "/api/tasks?state=unsorted" },
      { method: "GET" as const, url: `/api/tasks/${id}` },
      { method: "POST" as const, url: "/api/tasks" },
    ]) {
      const response = await server.inject({
        ...route,
        headers: { origin, "taskapp-account": mine.accountId },
        ...(route.method === "POST" ? { payload: { id, words: "no session" } } : {}),
      });
      expect(response.statusCode, route.url).toBe(401);
      expect(response.json()).toEqual({ code: "signed_out" });
    }
  });
});
