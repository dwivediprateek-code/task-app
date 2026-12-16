import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { projectSummaries } from "../../src/server/features/project-changes/index.ts";
import { changeResetDay, resetSchedule } from "../../src/server/features/resets/index.ts";
import { chaseRows, laterSources, twoWeekRows } from "../../src/server/features/tasks/index.ts";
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

async function insertStoredTask(
  browser: Browser,
  over: {
    words?: string;
    state: "ready" | "with_others" | "later" | "done";
    projectId?: string;
    dueOn?: string;
    bringBackOn?: string;
    doneAt?: Date;
    handedOverOn?: string;
    lastLookedAt?: Date;
    createdAt?: Date;
  },
): Promise<string> {
  const id = uuidv7();
  const created = over.createdAt ?? new Date("2026-12-01T09:00:00Z");
  await real
    .as("owner")
    .insertInto("tasks")
    .values({
      id,
      account_id: browser.accountId,
      words: over.words ?? "A reset row",
      note: "",
      state: over.state,
      place_id: over.state === "ready" ? (browser.places[0] ?? null) : null,
      ready_since: over.state === "ready" ? created : null,
      done_at: over.state === "done" ? (over.doneAt ?? created) : null,
      last_change_id: uuidv7(),
      words_before_sort: null,
      note_before_sort: null,
      with_whom: over.state === "with_others" ? "Sam" : null,
      handed_over_on: over.state === "with_others" ? (over.handedOverOn ?? "2026-12-01") : null,
      state_before_trash: null,
      trashed_at: null,
      project_id: over.projectId ?? null,
      trashed_with_project: false,
      due_on: over.dueOn ?? null,
      bring_back_on: over.bringBackOn ?? null,
      last_looked_at: over.lastLookedAt ?? null,
      created_at: created,
      updated_at: created,
    })
    .execute();
  return id;
}

async function insertStoredProject(
  browser: Browser,
  over: {
    name: string;
    state: "active" | "later";
    lastLookedAt?: Date;
    createdAt?: Date;
  },
): Promise<string> {
  const id = uuidv7();
  const created = over.createdAt ?? new Date("2026-12-01T09:00:00Z");
  await real
    .as("owner")
    .insertInto("projects")
    .values({
      id,
      account_id: browser.accountId,
      name: over.name,
      done_when: "",
      state: over.state,
      state_before_trash: null,
      finished_at: null,
      trashed_at: null,
      last_change_id: uuidv7(),
      last_looked_at: over.lastLookedAt ?? null,
      created_at: created,
      updated_at: created,
    })
    .execute();
  return id;
}

describe("AC-006.4 what step 2 shows", () => {
  test("the 7-day edges, and a Later project's tasks left out", async () => {
    const browser = await newAccount("two-weeks@example.com");
    const hiddenProject = await insertStoredProject(browser, { name: "Hidden", state: "later" });

    const doneIn = await insertStoredTask(browser, {
      state: "done",
      doneAt: new Date("2026-12-07T12:00:00Z"),
    });
    const doneOut = await insertStoredTask(browser, {
      state: "done",
      doneAt: new Date("2026-12-06T12:00:00Z"),
    });
    const dueIn = await insertStoredTask(browser, { state: "ready", dueOn: "2026-12-21" });
    const dueOut = await insertStoredTask(browser, { state: "ready", dueOn: "2026-12-22" });
    const backIn = await insertStoredTask(browser, { state: "later", bringBackOn: "2026-12-16" });
    const hidden = await insertStoredTask(browser, {
      state: "ready",
      dueOn: "2026-12-15",
      projectId: hiddenProject,
    });

    const weeks = await database.withAccount(browser.accountId, (product) =>
      twoWeekRows(product, "2026-12-14", "UTC"),
    );

    expect(weeks.done.map((row) => row.id)).toEqual([doneIn]);
    expect(weeks.ahead.map((row) => row.id)).toEqual([backIn, dueIn]);
    const all = [...weeks.done, ...weeks.ahead, ...weeks.overdue].map((row) => row.id);
    expect(all).not.toContain(doneOut);
    expect(all).not.toContain(dueOut);
    expect(all).not.toContain(hidden);
  });
});

describe("AC-006.6 what step 4 asks about", () => {
  test("7 days exactly counts, longest waiting first, and a Later project's tasks are left out", async () => {
    const browser = await newAccount("chase@example.com");
    const hiddenProject = await insertStoredProject(browser, { name: "Hidden", state: "later" });

    const sixDays = await insertStoredTask(browser, {
      state: "with_others",
      handedOverOn: "2026-12-08",
    });
    const sevenDays = await insertStoredTask(browser, {
      state: "with_others",
      handedOverOn: "2026-12-07",
    });
    const eightDays = await insertStoredTask(browser, {
      state: "with_others",
      handedOverOn: "2026-12-06",
    });
    const hidden = await insertStoredTask(browser, {
      state: "with_others",
      handedOverOn: "2026-12-01",
      projectId: hiddenProject,
    });

    const rows = await database.withAccount(browser.accountId, (product) =>
      chaseRows(product, "2026-12-14"),
    );
    expect(rows.map((row) => row.id)).toEqual([eightDays, sevenDays]);
    expect(rows.map((row) => row.id)).not.toContain(sixDays);
    expect(rows.map((row) => row.id)).not.toContain(hidden);
  });
});

describe("AC-006.7 what step 5 asks about", () => {
  test("never looked at first, then longest ago; a Later project is one item; at most 10", async () => {
    const browser = await newAccount("look-through@example.com");
    const since = new Date("2026-12-13T10:00:00Z");

    const laterProject = await insertStoredProject(browser, {
      name: "A later project",
      state: "later",
      createdAt: new Date("2026-11-30T09:00:00Z"),
    });
    const taskInsideIt = await insertStoredTask(browser, {
      state: "later",
      projectId: laterProject,
      createdAt: new Date("2026-11-01T09:00:00Z"),
    });

    const never = [];
    for (let day = 1; day <= 7; day += 1) {
      never.push(
        await insertStoredTask(browser, {
          state: "later",
          createdAt: new Date(`2026-12-${String(day).padStart(2, "0")}T09:00:00Z`),
        }),
      );
    }
    const lookedOld = await insertStoredTask(browser, {
      state: "later",
      createdAt: new Date("2026-11-01T09:00:00Z"),
      lastLookedAt: new Date("2026-12-05T09:00:00Z"),
    });
    const lookedNewer = await insertStoredTask(browser, {
      state: "later",
      createdAt: new Date("2026-11-02T09:00:00Z"),
      lastLookedAt: new Date("2026-12-10T09:00:00Z"),
    });
    const lookedLatest = await insertStoredTask(browser, {
      state: "later",
      createdAt: new Date("2026-11-03T09:00:00Z"),
      lastLookedAt: new Date("2026-12-11T09:00:00Z"),
    });
    const lookedSince = await insertStoredTask(browser, {
      state: "later",
      createdAt: new Date("2026-11-04T09:00:00Z"),
      lastLookedAt: new Date("2026-12-13T11:00:00Z"),
    });
    const activeTask = await insertStoredTask(browser, { state: "ready" });

    const sources = await database.withAccount(browser.accountId, (product) =>
      laterSources(product, since),
    );

    expect(sources).toHaveLength(10);
    expect(sources[0]).toEqual(
      expect.objectContaining({
        kind: "project",
        project: expect.objectContaining({ id: laterProject }),
      }),
    );
    expect(sources.slice(1, 8).map((source) => source.kind === "task" && source.task.id)).toEqual(
      never,
    );
    expect(sources.slice(8).map((source) => source.kind === "task" && source.task.id)).toEqual([
      lookedOld,
      lookedNewer,
    ]);

    const ids = sources.flatMap((source) =>
      source.kind === "task" ? [source.task.id] : [source.project.id],
    );
    expect(ids).not.toContain(lookedLatest);
    expect(ids).not.toContain(lookedSince);
    expect(ids).not.toContain(taskInsideIt);
    expect(ids).not.toContain(activeTask);
  });
});

describe("AC-006.5 stuck projects use the Projects order", () => {
  test("stuck ones first, then by name, and a step with someone stops it being stuck", async () => {
    const browser = await newAccount("stuck-order@example.com");
    const first = await insertStoredProject(browser, { name: "Aaa", state: "active" });
    const second = await insertStoredProject(browser, { name: "Bbb", state: "active" });
    await insertStoredTask(browser, { state: "with_others", projectId: second });

    const summaries = await database.withAccount(browser.accountId, (product) =>
      projectSummaries(product, "2026-12-14"),
    );
    expect(summaries.map((summary) => [summary.name, summary.stuck])).toEqual([
      ["Aaa", true],
      ["Bbb", false],
    ]);
    expect(summaries[0]?.id).toBe(first);
  });
});

describe("AC-009.11 first week follows the reset schedule", () => {
  test("sorting after a reset day change records the new week's first day", async () => {
    clock = new Date("2026-12-15T09:00:00Z");
    const browser = await newAccount("first-week-schedule@example.com");
    await database.withAccount(browser.accountId, (product) =>
      changeResetDay(product, browser.accountId, "2026-12-15", 1, clock),
    );
    expect(await database.withAccount(browser.accountId, resetSchedule)).toEqual([
      { day: 1, startsOn: "2026-12-21", stretchedFrom: "2026-12-13" },
    ]);

    clock = new Date("2026-12-22T09:00:00Z");
    const loose = await catchHere(browser, "First loose end on the new schedule");
    expect((await sortHere(browser, loose)).statusCode).toBe(200);
    expect((await settingsOf(browser.accountId))?.first_week_starts_on).toBe("2026-12-21");
  });
});
