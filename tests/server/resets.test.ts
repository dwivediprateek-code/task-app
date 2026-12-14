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

async function catchHere(browser: Browser, words: string): Promise<string> {
  const id = uuidv7();
  const response = await server.inject({
    method: "POST",
    url: "/api/tasks",
    headers: headersOf(browser),
    payload: { id, words },
  });
  expect(response.statusCode).toBe(201);
  return id;
}

function sortHere(browser: Browser, id: string, changeId = uuidv7()) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/sort`,
    headers: headersOf(browser),
    payload: { changeId, words: "Call the plumber", placeId: browser.places[0] },
  });
}

function moveHere(
  browser: Browser,
  id: string,
  to: "with_others" | "later" | "done" | "trashed",
  changeId = uuidv7(),
  withWhom?: string,
) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/move`,
    headers: headersOf(browser),
    payload: { changeId, to, ...(withWhom ? { withWhom } : {}) },
  });
}

function undoHere(browser: Browser, id: string, undoes: string, changeId = uuidv7()) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/undo-card`,
    headers: headersOf(browser),
    payload: { changeId, undoes },
  });
}

async function createProject(browser: Browser, name: string): Promise<string> {
  const id = uuidv7();
  const response = await server.inject({
    method: "POST",
    url: "/api/projects",
    headers: headersOf(browser),
    payload: { id, changeId: uuidv7(), name },
  });
  expect(response.statusCode).toBe(201);
  return id;
}

function moveProjectHere(
  browser: Browser,
  id: string,
  from: "active" | "later" | "finished" | "trashed",
  to: "active" | "later" | "finished" | "trashed",
  changeId = uuidv7(),
) {
  return server.inject({
    method: "POST",
    url: `/api/projects/${id}/move`,
    headers: headersOf(browser),
    payload: { changeId, from, to },
  });
}

function restoreProjectHere(browser: Browser, id: string, changeId = uuidv7()) {
  return server.inject({
    method: "POST",
    url: `/api/projects/${id}/restore`,
    headers: headersOf(browser),
    payload: { changeId },
  });
}

function restoreHere(browser: Browser, id: string, undoes: string, changeId = uuidv7()) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/restore`,
    headers: headersOf(browser),
    payload: { changeId, undoes },
  });
}

async function settingsOf(accountId: string) {
  return real
    .as("owner")
    .selectFrom("reset_settings")
    .selectAll()
    .where("account_id", "=", accountId)
    .executeTakeFirst();
}

async function taskRow(id: string) {
  return real
    .as("owner")
    .selectFrom("tasks")
    .select(["last_looked_at", "last_change_id"])
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
}

async function projectRow(id: string) {
  return real
    .as("owner")
    .selectFrom("projects")
    .select(["last_looked_at", "last_change_id"])
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
}

describe("AC-006.10 the first week is the week of the first sort", () => {
  test("each of the card's four actions starts it once", async () => {
    clock = new Date("2026-12-13T09:00:00Z");

    const sorted = await newAccount("sorted@example.com");
    expect((await sortHere(sorted, await catchHere(sorted, "Call the plumber"))).statusCode).toBe(
      200,
    );
    expect((await settingsOf(sorted.accountId))?.first_week_starts_on).toBe("2026-12-13");

    const kept = await newAccount("kept@example.com");
    expect((await moveHere(kept, await catchHere(kept, "Build a shed"), "later")).statusCode).toBe(
      200,
    );
    expect((await settingsOf(kept.accountId))?.first_week_starts_on).toBe("2026-12-13");

    const done = await newAccount("done@example.com");
    expect((await moveHere(done, await catchHere(done, "Pay the bill"), "done")).statusCode).toBe(
      200,
    );
    expect((await settingsOf(done.accountId))?.first_week_starts_on).toBe("2026-12-13");

    const trashed = await newAccount("trashed@example.com");
    expect(
      (await moveHere(trashed, await catchHere(trashed, "Old idea"), "trashed")).statusCode,
    ).toBe(200);
    expect((await settingsOf(trashed.accountId))?.first_week_starts_on).toBe("2026-12-13");
  });

  test("a later sort doesn't move the first week", async () => {
    const browser = await newAccount("later-week@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    await sortHere(browser, await catchHere(browser, "First thought"));
    expect((await settingsOf(browser.accountId))?.first_week_starts_on).toBe("2026-12-13");

    clock = new Date("2026-12-20T09:00:00Z");
    await sortHere(browser, await catchHere(browser, "Second thought"));
    expect((await settingsOf(browser.accountId))?.first_week_starts_on).toBe("2026-12-13");
  });

  test("a retry and an Undo leave the first week where it was", async () => {
    const browser = await newAccount("retry@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const id = await catchHere(browser, "Retried thought");
    const changeId = uuidv7();
    expect((await sortHere(browser, id, changeId)).statusCode).toBe(200);

    clock = new Date("2026-12-20T09:00:00Z");
    expect((await sortHere(browser, id, changeId)).statusCode).toBe(200);
    expect((await settingsOf(browser.accountId))?.first_week_starts_on).toBe("2026-12-13");

    expect((await undoHere(browser, id, changeId)).statusCode).toBe(200);
    expect((await settingsOf(browser.accountId))?.first_week_starts_on).toBe("2026-12-13");
  });

  test("a sort that is refused starts no week", async () => {
    const browser = await newAccount("refused@example.com");
    const id = await catchHere(browser, "Not really sorted");
    const response = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/sort`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), words: "" },
    });
    expect(response.statusCode).toBe(422);
    expect(await settingsOf(browser.accountId)).toBeUndefined();
  });
});

describe("AC-006.7 putting something in Later counts as looking at it", () => {
  test("a task moved to Later is looked at, and restoring it later doesn't refresh that", async () => {
    const browser = await newAccount("task-look@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const id = await catchHere(browser, "Maybe next year");
    const toLater = uuidv7();
    expect((await moveHere(browser, id, "later", toLater)).statusCode).toBe(200);

    const looked = await taskRow(id);
    expect(looked.last_looked_at?.toISOString()).toBe("2026-12-13T09:00:00.000Z");
    expect(looked.last_change_id).toBe(toLater);

    clock = new Date("2026-12-15T09:00:00Z");
    expect((await moveHere(browser, id, "trashed")).statusCode).toBe(200);
    clock = new Date("2026-12-16T09:00:00Z");
    expect((await restoreHere(browser, id, await trashedChangeId(id))).statusCode).toBe(200);

    const restored = await taskRow(id);
    expect(restored.last_looked_at?.toISOString()).toBe("2026-12-13T09:00:00.000Z");
  });

  test("a project moved to Later is looked at, and restoring it doesn't refresh that", async () => {
    const browser = await newAccount("project-look@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const id = await createProject(browser, "Garden fence");
    expect((await moveProjectHere(browser, id, "active", "later")).statusCode).toBe(200);

    const looked = await projectRow(id);
    expect(looked.last_looked_at?.toISOString()).toBe("2026-12-13T09:00:00.000Z");

    clock = new Date("2026-12-15T09:00:00Z");
    expect((await moveProjectHere(browser, id, "later", "trashed")).statusCode).toBe(200);
    clock = new Date("2026-12-16T09:00:00Z");
    expect((await restoreProjectHere(browser, id)).statusCode).toBe(200);

    const restored = await projectRow(id);
    expect(restored.last_looked_at?.toISOString()).toBe("2026-12-13T09:00:00.000Z");
  });

  test("the look is set in the same change, and changes no change ID of its own", async () => {
    const browser = await newAccount("look-change@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const id = await catchHere(browser, "A kept task");
    const changeId = uuidv7();
    await moveHere(browser, id, "later", changeId);
    const row = await taskRow(id);
    // One change did both, so a repeat still finds its own ID and doesn't apply twice.
    expect(row.last_change_id).toBe(changeId);
    expect(row.last_looked_at?.toISOString()).toBe("2026-12-13T09:00:00.000Z");
  });
});

async function trashedChangeId(id: string): Promise<string> {
  const task = await real
    .as("owner")
    .selectFrom("tasks")
    .select("last_change_id")
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
  return task.last_change_id as string;
}
