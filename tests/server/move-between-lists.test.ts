import { randomUUID } from "node:crypto";
import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import type { TaskState } from "../../src/server/db/tables.ts";
import { purgeTrash } from "../../src/server/features/tasks/index.ts";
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

async function insertTask(
  browser: Browser,
  values: {
    words: string;
    state: TaskState;
    place_id?: string | null;
    ready_since?: Date | null;
    done_at?: Date | null;
    with_whom?: string | null;
    handed_over_on?: string | null;
    state_before_trash?: TaskState | null;
    trashed_at?: Date | null;
    last_change_id?: string | null;
  },
): Promise<string> {
  const id = uuidv7();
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
      last_change_id: values.last_change_id === undefined ? uuidv7() : values.last_change_id,
      words_before_sort: null,
      note_before_sort: null,
      with_whom: values.with_whom ?? null,
      handed_over_on: values.handed_over_on ?? null,
      state_before_trash: values.state_before_trash ?? null,
      trashed_at: values.trashed_at ?? null,
      trashed_with_project: false,
      created_at: clock,
      updated_at: clock,
    })
    .execute();
  return id;
}

function moveHere(
  browser: Browser,
  id: string,
  body: {
    to: "ready" | "with_others" | "later" | "done" | "trashed";
    changeId?: string;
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

async function restoreHere(
  browser: Browser,
  id: string,
  options: { changeId?: string; undoes?: string } = {},
) {
  const undoes = options.undoes ?? (await taskInDatabase(id)).last_change_id;
  if (!undoes) throw new Error("the trashed task has no change ID");
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/restore`,
    headers: headersOf(browser),
    payload: { changeId: options.changeId ?? uuidv7(), undoes },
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

describe("AC-003.4 to AC-003.6 moving between lists", () => {
  test("Ready to Later keeps the place and drops a name", async () => {
    const browser = await newAccount("ready-later@example.com");
    const id = await insertTask(browser, {
      words: "At the computer",
      state: "ready",
      place_id: placeOf(browser, 0),
      ready_since: clock,
    });
    const response = await moveHere(browser, id, { to: "later" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ state: "later", placeId: placeOf(browser, 0) });
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "later",
      place_id: placeOf(browser, 0),
      ready_since: null,
      with_whom: null,
    });
  });

  test("Ready to With others keeps the name and today, and drops the place", async () => {
    const browser = await newAccount("ready-someone@example.com");
    const id = await insertTask(browser, {
      words: "Waiting on a reply",
      state: "ready",
      place_id: placeOf(browser, 0),
      ready_since: clock,
    });
    const response = await moveHere(browser, id, { to: "with_others", withWhom: "Sam" });
    expect(response.statusCode).toBe(200);
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "with_others",
      place_id: null,
      with_whom: "Sam",
      handed_over_on: "2026-12-13",
      ready_since: null,
    });
  });

  test("Later to Ready needs a place, and uses the existing one", async () => {
    const browser = await newAccount("later-ready@example.com");
    const withPlace = await insertTask(browser, {
      words: "Has a place",
      state: "later",
      place_id: placeOf(browser, 3),
    });
    const response = await moveHere(browser, withPlace, { to: "ready" });
    expect(response.statusCode).toBe(200);
    expect((await taskInDatabase(withPlace)).place_id).toBe(placeOf(browser, 3));

    const noPlace = await insertTask(browser, { words: "No place", state: "later" });
    const refused = await moveHere(browser, noPlace, { to: "ready" });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toEqual({ code: "invalid", fields: { placeId: "missing" } });
    const chosen = await moveHere(browser, noPlace, { to: "ready", placeId: placeOf(browser, 2) });
    expect(chosen.statusCode).toBe(200);
    expect((await taskInDatabase(noPlace)).state).toBe("ready");
  });

  test("With others to Done keeps the name and day", async () => {
    const browser = await newAccount("someone-done@example.com");
    const id = await insertTask(browser, {
      words: "They did it",
      state: "with_others",
      with_whom: "Alex",
      handed_over_on: "2026-12-11",
    });
    expect((await moveHere(browser, id, { to: "done" })).statusCode).toBe(200);
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "done",
      with_whom: "Alex",
      handed_over_on: "2026-12-11",
      done_at: clock,
    });
  });

  test("Done given a name keeps its place as well", async () => {
    const browser = await newAccount("named-done@example.com");
    const id = await insertTask(browser, {
      words: "Handed over and finished",
      state: "later",
      place_id: placeOf(browser, 2),
    });
    expect((await moveHere(browser, id, { to: "done", withWhom: "Alex" })).statusCode).toBe(200);
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "done",
      place_id: placeOf(browser, 2),
      with_whom: "Alex",
      handed_over_on: "2026-12-13",
      done_at: clock,
    });
  });

  test("Done to Later clears the done moment and keeps a place", async () => {
    const browser = await newAccount("done-later@example.com");
    const id = await insertTask(browser, {
      words: "Done before",
      state: "done",
      place_id: placeOf(browser, 1),
      done_at: clock,
    });
    expect((await moveHere(browser, id, { to: "later" })).statusCode).toBe(200);
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({ state: "later", done_at: null, place_id: placeOf(browser, 1) });
  });

  test("Unsorted to Ready through a move still keeps the original words in the note", async () => {
    const browser = await newAccount("unsorted-ready@example.com");
    const id = await insertTask(browser, { words: "Original words", state: "unsorted" });
    await real
      .as("owner")
      .updateTable("tasks")
      .set({ note: "old note" })
      .where("id", "=", id)
      .execute();
    expect(
      (
        await moveHere(browser, id, {
          to: "ready",
          words: "Changed words",
          placeId: placeOf(browser, 0),
        })
      ).statusCode,
    ).toBe(200);
    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "ready",
      words: "Changed words",
      note: "Original words\n\nold note",
      words_before_sort: "Original words",
    });
  });

  test("a move to the same state or out of Trash is refused", async () => {
    const browser = await newAccount("same-move@example.com");
    const ready = await insertTask(browser, {
      words: "Ready",
      state: "ready",
      place_id: placeOf(browser, 0),
      ready_since: clock,
    });
    expect((await moveHere(browser, ready, { to: "ready" })).statusCode).toBe(409);
    const trashed = await insertTask(browser, {
      words: "In the bin",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: clock,
    });
    expect((await moveHere(browser, trashed, { to: "later" })).statusCode).toBe(409);
  });
});

describe("AC-003.7 restoring from Trash", () => {
  test("a task returns to each state it came from", async () => {
    const browser = await newAccount("restore-states@example.com");
    const ready = await insertTask(browser, {
      words: "Was ready",
      state: "trashed",
      state_before_trash: "ready",
      place_id: placeOf(browser, 0),
      ready_since: new Date("2026-12-10T09:00:00Z"),
      trashed_at: clock,
    });
    expect((await restoreHere(browser, ready)).statusCode).toBe(200);
    expect(await taskInDatabase(ready)).toMatchObject({
      state: "ready",
      place_id: placeOf(browser, 0),
      ready_since: new Date("2026-12-10T09:00:00Z"),
      state_before_trash: null,
      trashed_at: null,
    });

    const later = await insertTask(browser, {
      words: "Was later",
      state: "trashed",
      state_before_trash: "later",
      trashed_at: clock,
    });
    expect((await restoreHere(browser, later)).statusCode).toBe(200);
    expect((await taskInDatabase(later)).state).toBe("later");

    const someone = await insertTask(browser, {
      words: "Was with someone",
      state: "trashed",
      state_before_trash: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-11",
      trashed_at: clock,
    });
    expect((await restoreHere(browser, someone)).statusCode).toBe(200);
    expect(await taskInDatabase(someone)).toMatchObject({
      state: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-11",
    });

    const done = await insertTask(browser, {
      words: "Was done",
      state: "trashed",
      state_before_trash: "done",
      done_at: new Date("2026-12-12T09:00:00Z"),
      trashed_at: clock,
    });
    expect((await restoreHere(browser, done)).statusCode).toBe(200);
    expect((await taskInDatabase(done)).done_at).toEqual(new Date("2026-12-12T09:00:00Z"));

    const unsorted = await insertTask(browser, {
      words: "Was a loose end",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: clock,
    });
    expect((await restoreHere(browser, unsorted)).statusCode).toBe(200);
    expect((await taskInDatabase(unsorted)).state).toBe("unsorted");
  });

  test("a Ready task with no place returns to Anywhere and says so", async () => {
    const browser = await newAccount("restore-anywhere@example.com");
    const id = await insertTask(browser, {
      words: "No place left",
      state: "trashed",
      state_before_trash: "ready",
      trashed_at: clock,
    });
    const response = await restoreHere(browser, id);
    expect(response.statusCode).toBe(200);
    expect(response.json().placeReplaced).toBe(true);
    const anywhere = await real
      .as("owner")
      .selectFrom("places")
      .select("id")
      .where("account_id", "=", browser.accountId)
      .where("is_anywhere", "=", true)
      .executeTakeFirstOrThrow();
    expect(response.json().task.placeId).toBe(anywhere.id);
    expect((await taskInDatabase(id)).place_id).toBe(anywhere.id);
  });

  test("after 30 days it is not found, and a changed task says so", async () => {
    const browser = await newAccount("restore-expired@example.com");
    const expired = await insertTask(browser, {
      words: "Too late",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: new Date(clock.getTime() - 30 * day),
    });
    const expiredResponse = await restoreHere(browser, expired);
    expect(expiredResponse.statusCode).toBe(404);
    expect(expiredResponse.json()).toEqual({ code: "not_found" });

    const changed = await insertTask(browser, {
      words: "Changed elsewhere",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: clock,
    });
    const stale = (await taskInDatabase(changed)).last_change_id as string;
    await real
      .as("owner")
      .updateTable("tasks")
      .set({ last_change_id: uuidv7() })
      .where("id", "=", changed)
      .execute();
    const changedResponse = await restoreHere(browser, changed, { undoes: stale });
    expect(changedResponse.statusCode).toBe(409);
    expect(changedResponse.json()).toEqual({ code: "changed" });
  });

  test("another account cannot restore it", async () => {
    const mine = await newAccount("restore-mine@example.com");
    const theirs = await newAccount("restore-theirs@example.com");
    const id = await insertTask(theirs, {
      words: "Theirs",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: clock,
    });
    expect((await restoreHere(mine, id)).statusCode).toBe(404);
  });
});

describe("AC-003.7 the 30-day purge", () => {
  test("deletes old trashed tasks for every account, in batches, and leaves the rest", async () => {
    const browser = await newAccount("purge@example.com");
    const other = await newAccount("purge-other@example.com");
    const old = await insertTask(browser, {
      words: "Old one",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: new Date(clock.getTime() - 31 * day),
    });
    const fresh = await insertTask(browser, {
      words: "Fresh one",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: new Date(clock.getTime() - 29 * day),
    });
    const otherOld = await insertTask(other, {
      words: "Other old",
      state: "trashed",
      state_before_trash: "unsorted",
      trashed_at: new Date(clock.getTime() - 40 * day),
    });

    const many = Array.from({ length: 501 }, (_, index) => ({
      id: randomUUID(),
      account_id: browser.accountId,
      words: `Batch ${index}`,
      note: "",
      state: "trashed" as const,
      place_id: null,
      ready_since: null,
      done_at: null,
      last_change_id: null,
      words_before_sort: null,
      note_before_sort: null,
      with_whom: null,
      handed_over_on: null,
      state_before_trash: "unsorted" as const,
      trashed_at: new Date(clock.getTime() - 32 * day),
      trashed_with_project: false,
      created_at: clock,
      updated_at: clock,
    }));
    await real.as("owner").insertInto("tasks").values(many).execute();

    // Earlier tests leave their own expired trash, so count what is really old before purging.
    const oldBefore = await real
      .as("owner")
      .selectFrom("tasks")
      .select("id")
      .where("state", "=", "trashed")
      .where("trashed_at", "<=", new Date(clock.getTime() - 30 * day))
      .execute();
    const deleted = await purgeTrash(database, clock);
    expect(deleted).toBe(oldBefore.length);
    const left = await real
      .as("owner")
      .selectFrom("tasks")
      .select("id")
      .where("id", "=", fresh)
      .execute();
    expect(left).toEqual([{ id: fresh }]);
    for (const id of [old, otherOld]) {
      expect(
        await real.as("owner").selectFrom("tasks").select("id").where("id", "=", id).execute(),
      ).toEqual([]);
    }
  });
});
