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
  body: { changeId?: string; words: string; placeId: string },
) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/sort`,
    headers: headersOf(browser),
    payload: { changeId: body.changeId ?? uuidv7(), words: body.words, placeId: body.placeId },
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

describe("AC-002.1 the quickest path", () => {
  test("a loose end becomes Ready at the chosen place, with the original kept", async () => {
    const browser = await newAccount("quick@example.com");
    const id = await catchHere(browser, { words: "Call the plumber", note: "about the leak" });

    clock = new Date("2026-12-13T09:00:00Z");
    const response = await sortHere(browser, id, {
      words: "Call the gas fitter",
      placeId: browser.places[1] as string,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id,
      words: "Call the gas fitter",
      placeId: browser.places[1],
      readySince: "2026-12-13T09:00:00.000Z",
      projectId: null,
      projectName: null,
      dueOn: null,
      bringBackOn: null,
    });

    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "ready",
      words: "Call the gas fitter",
      note: "Call the plumber\n\nabout the leak",
      place_id: browser.places[1],
      done_at: null,
      words_before_sort: "Call the plumber",
      note_before_sort: "about the leak",
    });
  });

  test("an unchanged first step keeps the note as it was", async () => {
    const browser = await newAccount("same-words@example.com");
    const id = await catchHere(browser, { words: "Call the plumber", note: "about the leak" });
    expect(
      (
        await sortHere(browser, id, {
          words: " Call the plumber ",
          placeId: browser.places[0] as string,
        })
      ).statusCode,
    ).toBe(200);
    expect((await taskInDatabase(id)).note).toBe("about the leak");
  });

  test("line breaks in the first step become one line", async () => {
    const browser = await newAccount("one-line@example.com");
    const id = await catchHere(browser, { words: "Call" });
    const response = await sortHere(browser, id, {
      words: "Call \n the plumber",
      placeId: browser.places[0] as string,
    });
    expect(response.json().words).toBe("Call the plumber");
  });

  test("the same change twice files one task", async () => {
    const browser = await newAccount("twice-sort@example.com");
    const id = await catchHere(browser, { words: "Once" });
    const changeId = uuidv7();
    const first = await sortHere(browser, id, {
      changeId,
      words: "Once",
      placeId: browser.places[0] as string,
    });
    clock = new Date("2026-12-13T09:00:07Z");
    const second = await sortHere(browser, id, {
      changeId,
      words: "Once",
      placeId: browser.places[0] as string,
    });
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(second.json().readySince).toBe("2026-12-13T09:00:00.000Z");
    expect((await taskInDatabase(id)).state).toBe("ready");
  });

  test("a repeat with another place applies that place and keeps the first Ready moment", async () => {
    const browser = await newAccount("repeat-place@example.com");
    const id = await catchHere(browser, { words: "Put it somewhere" });
    const changeId = uuidv7();
    clock = new Date("2026-12-13T09:00:00Z");
    await sortHere(browser, id, {
      changeId,
      words: "Put it somewhere",
      placeId: browser.places[0] as string,
    });
    clock = new Date("2026-12-13T09:00:09Z");
    const repeat = await sortHere(browser, id, {
      changeId,
      words: "Put it elsewhere",
      placeId: browser.places[3] as string,
    });
    expect(repeat.statusCode).toBe(200);
    const task = await taskInDatabase(id);
    expect(task.place_id).toBe(browser.places[3]);
    expect(task.words).toBe("Put it elsewhere");
    expect(task.ready_since?.toISOString()).toBe("2026-12-13T09:00:00.000Z");
  });

  test("two changes at the same moment still file once", async () => {
    const browser = await newAccount("same-moment-sort@example.com");
    const id = await catchHere(browser, { words: "At once" });
    const changeId = uuidv7();
    const answers = await Promise.all([
      sortHere(browser, id, { changeId, words: "At once", placeId: browser.places[0] as string }),
      sortHere(browser, id, { changeId, words: "At once", placeId: browser.places[0] as string }),
    ]);
    expect(answers.map((answer) => answer.statusCode)).toEqual([200, 200]);
    const ready = await real
      .as("owner")
      .selectFrom("tasks")
      .select("id")
      .where("state", "=", "ready")
      .where("id", "=", id)
      .execute();
    expect(ready).toHaveLength(1);
  });

  test("a task already sorted with another change is refused and left alone", async () => {
    const browser = await newAccount("already@example.com");
    const id = await catchHere(browser, { words: "Filed once" });
    await sortHere(browser, id, {
      words: "Filed once",
      placeId: browser.places[0] as string,
    });
    const again = await sortHere(browser, id, {
      words: "Filed twice",
      placeId: browser.places[1] as string,
    });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ code: "already_sorted" });
    const task = await taskInDatabase(id);
    expect(task.words).toBe("Filed once");
    expect(task.place_id).toBe(browser.places[0]);
  });
});

describe("AC-002.2 missing or too long", () => {
  test("nothing is saved, and each field says what is wrong", async () => {
    const browser = await newAccount("missing@example.com");
    const id = await catchHere(browser, { words: "Fill me in" });
    const empty = await sortHere(browser, id, {
      words: "   ",
      placeId: browser.places[0] as string,
    });
    expect(empty.statusCode).toBe(422);
    expect(empty.json()).toEqual({ code: "invalid", fields: { words: "missing" } });

    const noPlace = await sortHere(browser, id, { words: "Call", placeId: "" });
    expect(noPlace.statusCode).toBe(422);
    expect(noPlace.json()).toEqual({ code: "invalid", fields: { placeId: "missing" } });

    const long = await sortHere(browser, id, {
      words: "a".repeat(501),
      placeId: browser.places[0] as string,
    });
    expect(long.statusCode).toBe(422);
    expect(long.json()).toEqual({ code: "invalid", fields: { words: "too_long" } });

    expect((await taskInDatabase(id)).state).toBe("unsorted");
  });

  test("a bad change ID or missing place is refused", async () => {
    const browser = await newAccount("bad-change@example.com");
    const id = await catchHere(browser, { words: "Check the ID" });
    const bad = await sortHere(browser, id, {
      changeId: "018f4f8e-1234-4abc-8def-0123456789ab",
      words: "Check the ID",
      placeId: browser.places[0] as string,
    });
    expect(bad.statusCode).toBe(422);
    expect(bad.json().fields).toEqual({ changeId: "invalid" });

    const missing = await sortHere(browser, id, {
      words: "Check the ID",
      placeId: uuidv7(),
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ code: "place_not_found" });
  });
});

describe("AC-002.3 the original words are kept", () => {
  test("a note that can't hold the original words is refused", async () => {
    const browser = await newAccount("long-note@example.com");
    const id = await catchHere(browser, { words: "Original", note: "n".repeat(10_000) });
    const response = await sortHere(browser, id, {
      words: "Changed",
      placeId: browser.places[0] as string,
    });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({ code: "invalid", fields: { note: "too_long" } });
    expect((await taskInDatabase(id)).state).toBe("unsorted");
  });
});

describe("AC-002.5 undo a filed card", () => {
  test("it returns to Unsorted exactly as it was, in its old place in the list", async () => {
    const browser = await newAccount("undo@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const id = await catchHere(browser, { words: "Old words", note: "old note" });
    const createdAt = (await taskInDatabase(id)).created_at;
    const sortChange = uuidv7();
    await sortHere(browser, id, {
      changeId: sortChange,
      words: "New words",
      placeId: browser.places[2] as string,
    });

    const response = await undoHere(browser, id, { undoes: sortChange });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id,
      words: "Old words",
      project: null,
      projectKept: false,
    });

    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "unsorted",
      words: "Old words",
      note: "old note",
      place_id: null,
      ready_since: null,
      done_at: null,
      words_before_sort: null,
      note_before_sort: null,
    });
    expect(task.created_at).toEqual(createdAt);
  });

  test("a repeat of the undo changes nothing", async () => {
    const browser = await newAccount("undo-twice@example.com");
    const id = await catchHere(browser, { words: "Back again" });
    const sortChange = uuidv7();
    await sortHere(browser, id, {
      changeId: sortChange,
      words: "Back again",
      placeId: browser.places[0] as string,
    });
    const undoChange = uuidv7();
    expect(
      (await undoHere(browser, id, { changeId: undoChange, undoes: sortChange })).statusCode,
    ).toBe(200);
    expect(
      (await undoHere(browser, id, { changeId: undoChange, undoes: sortChange })).statusCode,
    ).toBe(200);
  });

  test("a change made since makes undo say so and leave the task alone", async () => {
    const browser = await newAccount("undo-changed@example.com");
    const id = await catchHere(browser, { words: "Mine" });
    const sortChange = uuidv7();
    await sortHere(browser, id, {
      changeId: sortChange,
      words: "Mine",
      placeId: browser.places[0] as string,
    });
    // Another device changes it after this one filed.
    await real
      .as("owner")
      .updateTable("tasks")
      .set({ last_change_id: uuidv7() })
      .where("id", "=", id)
      .execute();
    const response = await undoHere(browser, id, { undoes: sortChange });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ code: "changed" });
    expect((await taskInDatabase(id)).state).toBe("ready");
  });
});

describe("AC-002.12 nobody reaches anyone else's task or place", () => {
  test("a second account gets the same not found, and nothing changes", async () => {
    const mine = await newAccount("sort-mine@example.com");
    const theirs = await newAccount("sort-theirs@example.com");
    const theirTask = await catchHere(theirs, { words: "Their thought" });

    const sortTheirs = await sortHere(mine, theirTask, {
      words: "Slipped in",
      placeId: mine.places[0] as string,
    });
    expect(sortTheirs.statusCode).toBe(404);
    expect(sortTheirs.json()).toEqual({ code: "not_found" });

    const myTask = await catchHere(mine, { words: "Mine to file" });
    const theirPlace = await sortHere(mine, myTask, {
      words: "Mine to file",
      placeId: theirs.places[0] as string,
    });
    expect(theirPlace.statusCode).toBe(404);
    expect(theirPlace.json()).toEqual({ code: "place_not_found" });

    const undoTheirs = await undoHere(mine, theirTask, { undoes: uuidv7() });
    expect(undoTheirs.statusCode).toBe(404);

    expect((await taskInDatabase(theirTask)).state).toBe("unsorted");
    expect((await taskInDatabase(myTask)).state).toBe("unsorted");
  });
});

describe("AC-002.7 and AC-002.12 places and Ready", () => {
  test("places come in the person's order, and Ready is in the order it became Ready", async () => {
    const browser = await newAccount("ready-order@example.com");
    const places = await server.inject({
      method: "GET",
      url: "/api/places",
      headers: headersOf(browser),
    });
    expect(places.statusCode).toBe(200);
    expect(places.json()).toEqual([
      { id: browser.places[0], name: "Computer", colour: "blue", isAnywhere: false },
      { id: browser.places[1], name: "Calls", colour: "green", isAnywhere: false },
      { id: browser.places[2], name: "Errands", colour: "yellow", isAnywhere: false },
      { id: browser.places[3], name: "Home", colour: "coral", isAnywhere: false },
      { id: browser.places[4], name: "Anywhere", colour: "lilac", isAnywhere: true },
    ]);

    const later = await catchHere(browser, { words: "Later" });
    clock = new Date("2026-12-13T09:00:01Z");
    const earlier = await catchHere(browser, { words: "Earlier" });
    clock = new Date("2026-12-13T09:00:02Z");
    await sortHere(browser, later, {
      words: "Later",
      placeId: browser.places[3] as string,
    });
    clock = new Date("2026-12-13T09:00:00Z");
    await sortHere(browser, earlier, {
      words: "Earlier",
      placeId: browser.places[0] as string,
    });

    const ready = await server.inject({
      method: "GET",
      url: "/api/tasks?state=ready",
      headers: headersOf(browser),
    });
    expect(ready.statusCode).toBe(200);
    expect(ready.json()).toEqual([
      {
        id: earlier,
        words: "Earlier",
        placeId: browser.places[0],
        readySince: "2026-12-13T09:00:00.000Z",
        projectId: null,
        projectName: null,
        dueOn: null,
        bringBackOn: null,
      },
      {
        id: later,
        words: "Later",
        placeId: browser.places[3],
        readySince: "2026-12-13T09:00:02.000Z",
        projectId: null,
        projectName: null,
        dueOn: null,
        bringBackOn: null,
      },
    ]);
  });

  test("two at the same moment still have a fixed order", async () => {
    const browser = await newAccount("ready-tie@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const first = await catchHere(browser, { words: "Same moment 1" });
    const second = await catchHere(browser, { words: "Same moment 2" });
    await sortHere(browser, first, {
      words: "Same moment 1",
      placeId: browser.places[0] as string,
    });
    await sortHere(browser, second, {
      words: "Same moment 2",
      placeId: browser.places[0] as string,
    });
    const ready = await server.inject({
      method: "GET",
      url: "/api/tasks?state=ready",
      headers: headersOf(browser),
    });
    const ids = ready.json().map((task: { id: string }) => task.id);
    expect(ids).toEqual([...ids].sort());
  });

  test("a second account sees none of it", async () => {
    const mine = await newAccount("ready-mine@example.com");
    const theirs = await newAccount("ready-theirs@example.com");
    const id = await catchHere(mine, { words: "Mine alone" });
    await sortHere(mine, id, { words: "Mine alone", placeId: mine.places[0] as string });

    const theirPlaces = await server.inject({
      method: "GET",
      url: "/api/places",
      headers: headersOf(theirs),
    });
    expect(theirPlaces.json().map((place: { id: string }) => place.id)).toEqual(theirs.places);

    for (const url of ["/api/tasks?state=ready", "/api/tasks?state=unsorted"]) {
      const response = await server.inject({ method: "GET", url, headers: headersOf(theirs) });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([]);
    }
  });
});

function doneHere(browser: Browser, id: string, changeId = uuidv7()) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/done`,
    headers: headersOf(browser),
    payload: { changeId },
  });
}

function undoDoneHere(browser: Browser, id: string, undoes: string, changeId = uuidv7()) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/undo-done`,
    headers: headersOf(browser),
    payload: { changeId, undoes },
  });
}

async function readyTask(browser: Browser, words: string): Promise<string> {
  const id = await catchHere(browser, { words });
  await sortHere(browser, id, { words, placeId: browser.places[0] as string });
  return id;
}

describe("AC-002.9 ticking and undoing", () => {
  test("a tick is saved at once and keeps the place and Ready moment", async () => {
    const browser = await newAccount("tick@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const id = await readyTask(browser, "Buy milk");
    const before = await taskInDatabase(id);

    clock = new Date("2026-12-13T09:00:05Z");
    const changeId = uuidv7();
    const response = await doneHere(browser, id, changeId);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ id });

    const task = await taskInDatabase(id);
    expect(task).toMatchObject({
      state: "done",
      done_at: new Date("2026-12-13T09:00:05Z"),
      place_id: before.place_id,
      ready_since: before.ready_since,
      words_before_sort: null,
      note_before_sort: null,
    });
  });

  test("the same tick twice changes nothing", async () => {
    const browser = await newAccount("tick-twice@example.com");
    const id = await readyTask(browser, "Only once");
    clock = new Date("2026-12-13T09:00:05Z");
    const changeId = uuidv7();
    await doneHere(browser, id, changeId);
    const first = await taskInDatabase(id);
    clock = new Date("2026-12-13T09:00:09Z");
    expect((await doneHere(browser, id, changeId)).statusCode).toBe(200);
    expect((await taskInDatabase(id)).done_at).toEqual(first.done_at);
  });

  test("undo puts it back in its old position, and a repeat changes nothing", async () => {
    const browser = await newAccount("undo-tick@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    const id = await readyTask(browser, "Put me back");
    const readySince = (await taskInDatabase(id)).ready_since;
    const tick = uuidv7();
    await doneHere(browser, id, tick);

    const undo = uuidv7();
    const response = await undoDoneHere(browser, id, tick, undo);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id,
      words: "Put me back",
      placeId: browser.places[0],
      readySince: readySince?.toISOString(),
      projectId: null,
      projectName: null,
      dueOn: null,
      bringBackOn: null,
      hiddenIn: null,
      leftProject: null,
    });
    const task = await taskInDatabase(id);
    expect(task.state).toBe("ready");
    expect(task.done_at).toBeNull();
    expect((await undoDoneHere(browser, id, tick, undo)).statusCode).toBe(200);
  });

  test("a task changed since says so, and a sort can't be undone after a tick", async () => {
    const browser = await newAccount("changed-tick@example.com");
    const id = await readyTask(browser, "Ticked later");
    const sortChange = (await taskInDatabase(id)).last_change_id as string;
    const tick = uuidv7();
    await doneHere(browser, id, tick);

    const sortUndo = await undoHere(browser, id, { undoes: sortChange });
    expect(sortUndo.statusCode).toBe(409);
    expect(sortUndo.json()).toEqual({ code: "changed" });

    const staleUndo = await undoDoneHere(browser, id, uuidv7());
    expect(staleUndo.statusCode).toBe(409);
    expect(staleUndo.json()).toEqual({ code: "changed" });
  });

  test("a loose end can't be ticked", async () => {
    const browser = await newAccount("tick-loose@example.com");
    const id = await catchHere(browser, { words: "Not ready yet" });
    expect((await doneHere(browser, id)).statusCode).toBe(409);
  });

  test("a second account can't tick or undo either", async () => {
    const mine = await newAccount("tick-mine@example.com");
    const theirs = await newAccount("tick-theirs@example.com");
    const theirTask = await readyTask(theirs, "Theirs ready");
    const theirChange = (await taskInDatabase(theirTask)).last_change_id as string;

    expect((await doneHere(mine, theirTask)).statusCode).toBe(404);
    expect((await undoDoneHere(mine, theirTask, theirChange)).statusCode).toBe(404);
    expect((await taskInDatabase(theirTask)).state).toBe("ready");
  });
});
