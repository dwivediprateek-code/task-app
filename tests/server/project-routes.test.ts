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
const clock = new Date("2026-12-13T09:00:00Z");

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

function createHere(
  browser: Browser,
  {
    id = uuidv7(),
    changeId = uuidv7(),
    name,
    doneWhen,
  }: {
    id?: string;
    changeId?: string;
    name: string;
    doneWhen?: string;
  },
) {
  return server.inject({
    method: "POST",
    url: "/api/projects",
    headers: headersOf(browser),
    payload: { id, changeId, name, ...(doneWhen === undefined ? {} : { doneWhen }) },
  });
}

async function aProject(browser: Browser, name: string): Promise<{ id: string; changeId: string }> {
  const id = uuidv7();
  const changeId = uuidv7();
  const answer = await createHere(browser, { id, changeId, name });
  expect(answer.statusCode).toBe(201);
  return { id, changeId };
}

function listHere(browser: Browser) {
  return server.inject({ method: "GET", url: "/api/projects", headers: headersOf(browser) });
}

function projectHere(browser: Browser, id: string) {
  return server.inject({ method: "GET", url: `/api/projects/${id}`, headers: headersOf(browser) });
}

async function placeFor(browser: Browser): Promise<string> {
  const row = await real
    .as("owner")
    .selectFrom("places")
    .select("id")
    .where("account_id", "=", browser.accountId)
    .where("is_anywhere", "=", false)
    .executeTakeFirstOrThrow();
  return row.id;
}

async function insertTask(
  browser: Browser,
  values: {
    words: string;
    state: "ready" | "with_others" | "later" | "done" | "trashed";
    projectId?: string;
    readySince?: Date;
    doneAt?: Date;
    handedOverOn?: string;
    createdAt?: Date;
    trashedAt?: Date;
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
      place_id: values.state === "ready" ? await placeFor(browser) : null,
      ready_since: values.readySince ?? null,
      done_at: values.doneAt ?? null,
      last_change_id: uuidv7(),
      words_before_sort: null,
      note_before_sort: null,
      with_whom: values.state === "with_others" ? "Sam" : null,
      handed_over_on: values.handedOverOn ?? null,
      state_before_trash: values.state === "trashed" ? "ready" : null,
      trashed_at: values.trashedAt ?? (values.state === "trashed" ? clock : null),
      project_id: values.projectId ?? null,
      trashed_with_project: false,
      created_at: values.createdAt ?? clock,
      updated_at: clock,
    })
    .execute();
  return id;
}

describe("AC-004.1 adding and editing a project", () => {
  test("adding answers 201, and the same change again answers 200 with the project as it is", async () => {
    const browser = await newAccount("project-add@example.com");
    const id = uuidv7();
    const changeId = uuidv7();

    const first = await createHere(browser, {
      id,
      changeId,
      name: "Move house",
      doneWhen: "Keys in hand",
    });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toEqual({
      id,
      name: "Move house",
      doneWhen: "Keys in hand",
      state: "active",
      lastChangeId: changeId,
    });

    // A lost answer, sent again with new words: the first save wins and nothing doubles.
    const again = await createHere(browser, { id, changeId, name: "Move house again" });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(first.json());

    const list = await listHere(browser);
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([
      { id, name: "Move house", ready: 0, withOthers: 0, lastChangeId: changeId },
    ]);
  });

  test("the name is 1 to 120 characters and Done when is up to 300, said beside the field", async () => {
    const browser = await newAccount("project-limits@example.com");

    const missing = await createHere(browser, { name: "   " });
    expect(missing.statusCode).toBe(422);
    expect(missing.json()).toEqual({ code: "invalid", fields: { name: "missing" } });

    const longName = await createHere(browser, { name: "n".repeat(121) });
    expect(longName.statusCode).toBe(422);
    expect(longName.json()).toEqual({ code: "invalid", fields: { name: "too_long" } });

    const longDoneWhen = await createHere(browser, {
      name: "Move house",
      doneWhen: "d".repeat(301),
    });
    expect(longDoneWhen.statusCode).toBe(422);
    expect(longDoneWhen.json()).toEqual({ code: "invalid", fields: { doneWhen: "too_long" } });

    const atLimits = await createHere(browser, {
      name: "n".repeat(120),
      doneWhen: "d".repeat(300),
    });
    expect(atLimits.statusCode).toBe(201);
    expect((await listHere(browser)).json()).toHaveLength(1);
  });

  test("two devices editing different fields both keep their work", async () => {
    const browser = await newAccount("project-fields@example.com");
    const { id } = await aProject(browser, "Move house");

    const named = await server.inject({
      method: "PATCH",
      url: `/api/projects/${id}`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), name: "Move to Leeds" },
    });
    expect(named.statusCode).toBe(200);
    const doneWhen = await server.inject({
      method: "PATCH",
      url: `/api/projects/${id}`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), doneWhen: "Every room painted" },
    });
    expect(doneWhen.statusCode).toBe(200);
    expect(doneWhen.json()).toMatchObject({
      name: "Move to Leeds",
      doneWhen: "Every room painted",
    });

    // A repeat of the first change answers with the project as it is now.
    const repeated = await server.inject({
      method: "PATCH",
      url: `/api/projects/${id}`,
      headers: headersOf(browser),
      payload: { changeId: named.json().lastChangeId, name: "Move to Leeds" },
    });
    expect(repeated.statusCode).toBe(200);
    expect(repeated.json()).toMatchObject({ doneWhen: "Every room painted" });
  });

  test("editing refuses an empty or too long field and saves nothing", async () => {
    const browser = await newAccount("project-edit-limits@example.com");
    const { id } = await aProject(browser, "Move house");

    const empty = await server.inject({
      method: "PATCH",
      url: `/api/projects/${id}`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), name: "  " },
    });
    expect(empty.statusCode).toBe(422);
    expect(empty.json()).toEqual({ code: "invalid", fields: { name: "missing" } });

    expect((await projectHere(browser, id)).json().name).toBe("Move house");
  });

  test("a repeat of another change is refused with changed", async () => {
    const browser = await newAccount("project-changed@example.com");
    const { id } = await aProject(browser, "Move house");
    const taken = uuidv7();
    await real
      .as("owner")
      .updateTable("projects")
      .set({ last_change_id: taken })
      .where("id", "=", id)
      .execute();

    const answer = await createHere(browser, { id, changeId: uuidv7(), name: "Slipped in" });
    expect(answer.statusCode).toBe(409);
    expect(answer.json()).toEqual({ code: "changed" });
    expect((await projectHere(browser, id)).json().name).toBe("Move house");
  });
});

describe("AC-004.1 and AC-004.5 the Projects list", () => {
  test("stuck ones come first, then by name, with Ready and With others counted", async () => {
    const browser = await newAccount("project-list@example.com");
    const stuckZebra = await aProject(browser, "Zebra");
    const movingApple = await aProject(browser, "Apple");
    const stuckBeetle = await aProject(browser, "beetle");
    const movingCherry = await aProject(browser, "Cherry");

    await insertTask(browser, {
      words: "One ready",
      state: "ready",
      projectId: movingApple.id,
      readySince: new Date("2026-12-13T08:00:00Z"),
    });
    await insertTask(browser, {
      words: "First ready",
      state: "ready",
      projectId: movingCherry.id,
      readySince: new Date("2026-12-13T08:00:00Z"),
    });
    await insertTask(browser, {
      words: "Second ready",
      state: "ready",
      projectId: movingCherry.id,
      readySince: new Date("2026-12-13T08:01:00Z"),
    });
    await insertTask(browser, {
      words: "With Sam",
      state: "with_others",
      projectId: movingCherry.id,
      handedOverOn: "2026-12-13",
    });
    // A project with only Later and Done tasks is stuck too.
    await insertTask(browser, { words: "Later", state: "later", projectId: stuckZebra.id });
    await insertTask(browser, {
      words: "Done",
      state: "done",
      projectId: stuckBeetle.id,
      doneAt: clock,
    });

    const list = await listHere(browser);
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([
      {
        id: stuckBeetle.id,
        name: "beetle",
        ready: 0,
        withOthers: 0,
        lastChangeId: stuckBeetle.changeId,
      },
      {
        id: stuckZebra.id,
        name: "Zebra",
        ready: 0,
        withOthers: 0,
        lastChangeId: stuckZebra.changeId,
      },
      {
        id: movingApple.id,
        name: "Apple",
        ready: 1,
        withOthers: 0,
        lastChangeId: movingApple.changeId,
      },
      {
        id: movingCherry.id,
        name: "Cherry",
        ready: 2,
        withOthers: 1,
        lastChangeId: movingCherry.changeId,
      },
    ]);
  });

  test("with no active projects the list is empty", async () => {
    const browser = await newAccount("project-empty@example.com");
    expect((await listHere(browser)).json()).toEqual([]);
  });
});

describe("AC-004.3 a project's own page", () => {
  test("its tasks come Ready, With others and Later, then Done, and never Trash", async () => {
    const browser = await newAccount("project-page@example.com");
    const { id, changeId } = await aProject(browser, "Move house");

    await insertTask(browser, {
      words: "Second ready",
      state: "ready",
      projectId: id,
      readySince: new Date("2026-12-13T08:01:00Z"),
    });
    await insertTask(browser, {
      words: "First ready",
      state: "ready",
      projectId: id,
      readySince: new Date("2026-12-13T08:00:00Z"),
    });
    await insertTask(browser, {
      words: "With Sam",
      state: "with_others",
      projectId: id,
      handedOverOn: "2026-12-13",
    });
    await insertTask(browser, { words: "Later", state: "later", projectId: id });
    await insertTask(browser, { words: "Done", state: "done", projectId: id, doneAt: clock });
    await insertTask(browser, { words: "In Trash", state: "trashed", projectId: id });

    const answer = await projectHere(browser, id);
    expect(answer.statusCode).toBe(200);
    const body = answer.json() as {
      name: string;
      lastChangeId: string;
      tasks: { words: string }[];
    };
    expect(body.name).toBe("Move house");
    expect(body.lastChangeId).toBe(changeId);
    expect(body.tasks.map((task) => task.words)).toEqual([
      "First ready",
      "Second ready",
      "With Sam",
      "Later",
      "Done",
    ]);
  });

  test("a project that doesn't exist, or isn't a project ID, is not found", async () => {
    const browser = await newAccount("project-missing@example.com");
    expect((await projectHere(browser, uuidv7())).statusCode).toBe(404);
    expect((await projectHere(browser, "not-an-id")).statusCode).toBe(404);
  });
});

describe("AC-004.13 another account's project", () => {
  test("is not found when read or changed, and nothing changes", async () => {
    const owner = await newAccount("project-owner@example.com");
    const other = await newAccount("project-other@example.com");
    const { id } = await aProject(owner, "Move house");

    expect((await projectHere(other, id)).statusCode).toBe(404);

    const changed = await server.inject({
      method: "PATCH",
      url: `/api/projects/${id}`,
      headers: headersOf(other),
      payload: { changeId: uuidv7(), name: "Slipped in" },
    });
    expect(changed.statusCode).toBe(404);
    expect(changed.json()).toEqual({ code: "not_found" });

    const list = await listHere(other);
    expect(list.json()).toEqual([]);
    expect((await projectHere(owner, id)).json().name).toBe("Move house");
  });

  test("the same ID can't be taken by another account", async () => {
    const owner = await newAccount("project-id-owner@example.com");
    const other = await newAccount("project-id-other@example.com");
    const { id } = await aProject(owner, "Move house");

    const taken = await createHere(other, { id, changeId: uuidv7(), name: "Slipped in" });
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toEqual({ code: "changed" });
    expect((await projectHere(owner, id)).json().name).toBe("Move house");
  });
});
