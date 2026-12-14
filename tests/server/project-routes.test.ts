import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { purgeTrash } from "../../src/server/features/tasks/index.ts";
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
    withPlace?: boolean;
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
      place_id: values.state === "ready" || values.withPlace ? await placeFor(browser) : null,
      ready_since: values.readySince ?? (values.state === "ready" ? clock : null),
      done_at: values.doneAt ?? (values.state === "done" ? clock : null),
      last_change_id: uuidv7(),
      words_before_sort: null,
      note_before_sort: null,
      with_whom: values.state === "with_others" ? "Sam" : null,
      handed_over_on: values.handedOverOn ?? (values.state === "with_others" ? "2026-12-13" : null),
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
      { id, name: "Move house", ready: 0, withOthers: 0, comingBack: 0, lastChangeId: changeId },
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
        comingBack: 0,
        lastChangeId: stuckBeetle.changeId,
      },
      {
        id: stuckZebra.id,
        name: "Zebra",
        ready: 0,
        withOthers: 0,
        comingBack: 0,
        lastChangeId: stuckZebra.changeId,
      },
      {
        id: movingApple.id,
        name: "Apple",
        ready: 1,
        withOthers: 0,
        comingBack: 0,
        lastChangeId: movingApple.changeId,
      },
      {
        id: movingCherry.id,
        name: "Cherry",
        ready: 2,
        withOthers: 1,
        comingBack: 0,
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

async function aPlace(browser: Browser): Promise<string> {
  const answer = await server.inject({
    method: "GET",
    url: "/api/places",
    headers: headersOf(browser),
  });
  return answer.json()[0].id as string;
}

function addStepHere(
  browser: Browser,
  projectId: string,
  step: {
    id?: string;
    changeId?: string;
    words: string;
    placeId?: string;
    withWhom?: string;
  },
) {
  return server.inject({
    method: "POST",
    url: `/api/projects/${projectId}/steps`,
    headers: headersOf(browser),
    payload: { id: step.id ?? uuidv7(), changeId: step.changeId ?? uuidv7(), ...step },
  });
}

function editTaskHere(
  browser: Browser,
  id: string,
  body: { changeId?: string; projectId?: string | null },
) {
  return server.inject({
    method: "PATCH",
    url: `/api/tasks/${id}`,
    headers: headersOf(browser),
    payload: {
      changeId: body.changeId ?? uuidv7(),
      ...(body.projectId === undefined ? {} : { projectId: body.projectId }),
    },
  });
}

describe("AC-004.2 adding a step", () => {
  test("it becomes a Ready task in the project, and the same step again makes one", async () => {
    const browser = await newAccount("step-add@example.com");
    const { id } = await aProject(browser, "Move house");
    const placeId = await aPlace(browser);
    const taskId = uuidv7();
    const changeId = uuidv7();

    const first = await addStepHere(browser, id, {
      id: taskId,
      changeId,
      words: "Call the plumber",
      placeId,
    });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({
      id: taskId,
      words: "Call the plumber",
      state: "ready",
      placeId,
      projectId: id,
      projectName: "Move house",
    });

    const again = await addStepHere(browser, id, {
      id: taskId,
      changeId,
      words: "Call the plumber twice",
      placeId,
    });
    expect(again.statusCode).toBe(200);
    expect(again.json().id).toBe(taskId);
    expect(again.json().words).toBe("Call the plumber");

    const ready = await server.inject({
      method: "GET",
      url: "/api/tasks?state=ready",
      headers: headersOf(browser),
    });
    expect(ready.json()).toEqual([
      {
        id: taskId,
        words: "Call the plumber",
        placeId,
        readySince: clock.toISOString(),
        projectId: id,
        projectName: "Move house",
        dueOn: null,
        bringBackOn: null,
      },
    ]);
  });

  test("a missing step or place is said beside its field", async () => {
    const browser = await newAccount("step-fields@example.com");
    const { id } = await aProject(browser, "Move house");
    const placeId = await aPlace(browser);

    const noWords = await addStepHere(browser, id, { words: "  ", placeId });
    expect(noWords.statusCode).toBe(422);
    expect(noWords.json()).toEqual({ code: "invalid", fields: { words: "missing" } });

    const noPlace = await addStepHere(browser, id, { words: "Call the plumber" });
    expect(noPlace.statusCode).toBe(422);
    expect(noPlace.json()).toEqual({ code: "invalid", fields: { placeId: "missing" } });

    const gone = await addStepHere(browser, id, {
      words: "Call the plumber",
      placeId: uuidv7(),
    });
    expect(gone.statusCode).toBe(404);
    expect(gone.json()).toEqual({ code: "place_not_found" });
  });

  test("only an active project can take a step", async () => {
    const browser = await newAccount("step-inactive@example.com");
    const placeId = await aPlace(browser);

    for (const state of ["later", "finished", "trashed"] as const) {
      const { id } = await aProject(browser, `Project in ${state}`);
      await real
        .as("owner")
        .updateTable("projects")
        .set({
          state,
          ...(state === "finished" ? { finished_at: clock } : {}),
          ...(state === "trashed"
            ? { state_before_trash: "active" as const, trashed_at: clock }
            : {}),
        })
        .where("id", "=", id)
        .execute();

      const answer = await addStepHere(browser, id, { words: "A step", placeId });
      expect(answer.statusCode).toBe(409);
      expect(answer.json()).toEqual({ code: "project_not_active" });
    }

    const missing = await addStepHere(browser, uuidv7(), { words: "A step", placeId });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ code: "not_found" });
  });
});

describe("AC-006.5 handing a project's step to someone", () => {
  test("a name makes a task with others, handed over today, and the project stops being stuck", async () => {
    const browser = await newAccount("step-hand-over@example.com");
    const { id } = await aProject(browser, "Move house");

    const before = await listHere(browser);
    expect(before.json()).toEqual([
      {
        id,
        name: "Move house",
        ready: 0,
        withOthers: 0,
        comingBack: 0,
        lastChangeId: expect.any(String),
      },
    ]);

    const taskId = uuidv7();
    const changeId = uuidv7();
    const answer = await addStepHere(browser, id, {
      id: taskId,
      changeId,
      words: "Ask Sam for the keys",
      withWhom: "  Sam ",
    });
    expect(answer.statusCode).toBe(201);
    expect(answer.json()).toMatchObject({
      id: taskId,
      words: "Ask Sam for the keys",
      state: "with_others",
      placeId: null,
      withWhom: "Sam",
      handedOverOn: "2026-12-13",
      projectId: id,
      projectName: "Move house",
    });

    const withOthers = await server.inject({
      method: "GET",
      url: "/api/tasks?state=with_others",
      headers: headersOf(browser),
    });
    expect(withOthers.json()).toMatchObject([
      { id: taskId, withWhom: "Sam", handedOverOn: "2026-12-13", projectId: id },
    ]);

    const after = await listHere(browser);
    expect(after.json()).toMatchObject([{ id, withOthers: 1, ready: 0 }]);
  });

  test("a name or a place, never both", async () => {
    const browser = await newAccount("step-both@example.com");
    const { id } = await aProject(browser, "Move house");
    const placeId = await aPlace(browser);

    const both = await addStepHere(browser, id, {
      words: "Ask Sam",
      placeId,
      withWhom: "Sam",
    });
    expect(both.statusCode).toBe(422);
    expect(both.json()).toEqual({ code: "invalid", fields: { withWhom: "both" } });

    const neither = await addStepHere(browser, id, { words: "Ask Sam" });
    expect(neither.statusCode).toBe(422);
    expect(neither.json()).toEqual({ code: "invalid", fields: { placeId: "missing" } });
  });

  test("a name is 1 to 60 characters, said beside its field", async () => {
    const browser = await newAccount("step-name-limits@example.com");
    const { id } = await aProject(browser, "Move house");

    const missing = await addStepHere(browser, id, { words: "Ask", withWhom: "   " });
    expect(missing.statusCode).toBe(422);
    expect(missing.json()).toEqual({ code: "invalid", fields: { withWhom: "missing" } });

    const long = await addStepHere(browser, id, { words: "Ask", withWhom: "n".repeat(61) });
    expect(long.statusCode).toBe(422);
    expect(long.json()).toEqual({ code: "invalid", fields: { withWhom: "too_long" } });
  });

  test("a retry makes one task, and keeps the day it was handed over", async () => {
    const browser = await newAccount("step-retry@example.com");
    const { id } = await aProject(browser, "Move house");
    const taskId = uuidv7();
    const changeId = uuidv7();

    const first = await addStepHere(browser, id, {
      id: taskId,
      changeId,
      words: "Ask Sam",
      withWhom: "Sam",
    });
    expect(first.statusCode).toBe(201);

    clock = new Date("2026-12-14T09:00:00Z");
    const again = await addStepHere(browser, id, {
      id: taskId,
      changeId,
      words: "Ask Sam again",
      withWhom: "Sam",
    });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({
      id: taskId,
      words: "Ask Sam",
      handedOverOn: "2026-12-13",
    });
    clock = new Date("2026-12-13T09:00:00Z");
  });

  test("another account can't hand a step to its project or use its place", async () => {
    const mine = await newAccount("step-mine@example.com");
    const theirs = await newAccount("step-theirs@example.com");
    const { id } = await aProject(mine, "Move house");
    const placeId = await aPlace(mine);

    const missing = await addStepHere(theirs, id, { words: "A step", placeId });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ code: "not_found" });

    const ownProject = await aProject(theirs, "Their project");
    const wrongPlace = await addStepHere(theirs, ownProject.id, {
      words: "A step",
      placeId,
    });
    expect(wrongPlace.statusCode).toBe(404);
    expect(wrongPlace.json()).toEqual({ code: "place_not_found" });
  });
});

describe("AC-004.11 a task's project", () => {
  test("it can change to an active project and back to none, in every state that allows it", async () => {
    const browser = await newAccount("task-project@example.com");
    const { id: projectId } = await aProject(browser, "Move house");

    for (const state of ["ready", "with_others", "later", "done"] as const) {
      const taskId = await insertTask(browser, { words: `Task in ${state}`, state });
      const joined = await editTaskHere(browser, taskId, { projectId });
      expect(joined.statusCode).toBe(200);
      expect(joined.json()).toMatchObject({ projectId, projectName: "Move house" });

      const left = await editTaskHere(browser, taskId, { projectId: null });
      expect(left.statusCode).toBe(200);
      expect(left.json()).toMatchObject({ projectId: null, projectName: null });
    }
  });

  test("a loose end and a task in Trash can't join one", async () => {
    const browser = await newAccount("task-project-refused@example.com");
    const { id: projectId } = await aProject(browser, "Move house");
    const caught = await server.inject({
      method: "POST",
      url: "/api/tasks",
      headers: headersOf(browser),
      payload: { id: uuidv7(), words: "A loose end" },
    });
    const looseEnd = caught.json().id as string;

    const refused = await editTaskHere(browser, looseEnd, { projectId });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toEqual({ code: "invalid", fields: { projectId: "not_allowed" } });

    const trashed = await insertTask(browser, { words: "In Trash", state: "trashed" });
    const alsoRefused = await editTaskHere(browser, trashed, { projectId });
    expect(alsoRefused.statusCode).toBe(422);
    expect(alsoRefused.json()).toEqual({ code: "invalid", fields: { projectId: "not_allowed" } });
  });

  test("a project in Later or a missing one is refused", async () => {
    const browser = await newAccount("task-project-inactive@example.com");
    const { id: projectId } = await aProject(browser, "Move house");
    await real
      .as("owner")
      .updateTable("projects")
      .set({ state: "later" })
      .where("id", "=", projectId)
      .execute();
    const taskId = await insertTask(browser, { words: "Ready task", state: "ready" });

    const notActive = await editTaskHere(browser, taskId, { projectId });
    expect(notActive.statusCode).toBe(409);
    expect(notActive.json()).toEqual({ code: "project_not_active" });

    const missing = await editTaskHere(browser, taskId, { projectId: uuidv7() });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ code: "project_not_found" });
  });
});

function moveProjectHere(
  browser: Browser,
  id: string,
  move: { changeId?: string; from: string; to: string; tasks?: "finish" | "keep" | "delete" },
) {
  return server.inject({
    method: "POST",
    url: `/api/projects/${id}/move`,
    headers: headersOf(browser),
    payload: {
      changeId: move.changeId ?? uuidv7(),
      from: move.from,
      to: move.to,
      ...(move.tasks === undefined ? {} : { tasks: move.tasks }),
    },
  });
}

async function listsOn(browser: Browser) {
  const get = async (url: string) =>
    (await server.inject({ method: "GET", url, headers: headersOf(browser) })).json();
  return {
    ready: await get("/api/tasks?state=ready"),
    withOthers: await get("/api/tasks?state=with_others"),
    later: await get("/api/tasks?state=later"),
    counts: await get("/api/tasks/counts"),
  };
}

describe("AC-004.9 moving a project to Later and back", () => {
  test("its tasks leave three lists and their counts, and come back exactly as they were", async () => {
    const browser = await newAccount("project-later@example.com");
    const { id } = await aProject(browser, "Move house");

    const readyId = await insertTask(browser, {
      words: "First ready",
      state: "ready",
      projectId: id,
      readySince: new Date("2026-12-13T08:00:00Z"),
    });
    const withOthersId = await insertTask(browser, {
      words: "With Sam",
      state: "with_others",
      projectId: id,
      handedOverOn: "2026-12-10",
    });
    const laterId = await insertTask(browser, {
      words: "Kept for later",
      state: "later",
      projectId: id,
      createdAt: new Date("2026-12-13T08:30:00Z"),
    });
    await insertTask(browser, {
      words: "Already done",
      state: "done",
      projectId: id,
      withPlace: true,
    });

    const before = await listsOn(browser);
    expect(before.ready.map((task: { id: string }) => task.id)).toEqual([readyId]);
    expect(before.withOthers.map((task: { id: string }) => task.id)).toEqual([withOthersId]);
    expect(before.later.map((task: { id: string }) => task.id)).toEqual([laterId]);
    expect(before.counts).toMatchObject({ withOthers: 1, later: 1, done: 1 });
    const detailBefore = (await projectHere(browser, id)).json();

    const moved = await moveProjectHere(browser, id, { from: "active", to: "later" });
    expect(moved.statusCode).toBe(200);
    expect(moved.json()).toMatchObject({ id, state: "later" });

    const hidden = await listsOn(browser);
    expect(hidden.ready).toEqual([]);
    expect(hidden.withOthers).toEqual([]);
    // The project itself is in Later; only its tasks are hidden.
    expect(hidden.later).toEqual([
      expect.objectContaining({ kind: "project", id, words: "Move house" }),
    ]);
    expect(hidden.counts).toMatchObject({ withOthers: 0, later: 1, done: 1 });
    // It leaves the Projects list, which shows active ones.
    expect((await listHere(browser)).json()).toEqual([]);
    // Inside it, its tasks never moved.
    expect((await projectHere(browser, id)).json().tasks).toEqual(detailBefore.tasks);

    const back = await moveProjectHere(browser, id, { from: "later", to: "active" });
    expect(back.statusCode).toBe(200);
    expect(back.json()).toMatchObject({ id, state: "active" });
    expect(await listsOn(browser)).toEqual(before);
  });

  test("a repeat answers with the project, and moving from the wrong state says changed", async () => {
    const browser = await newAccount("project-later-repeat@example.com");
    const { id } = await aProject(browser, "Move house");
    const changeId = uuidv7();

    const moved = await moveProjectHere(browser, id, { changeId, from: "active", to: "later" });
    expect(moved.statusCode).toBe(200);
    const again = await moveProjectHere(browser, id, { changeId, from: "active", to: "later" });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(moved.json());

    const stale = await moveProjectHere(browser, id, { from: "active", to: "later" });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({ code: "changed" });

    const unknown = await moveProjectHere(browser, uuidv7(), { from: "active", to: "later" });
    expect(unknown.statusCode).toBe(404);
  });

  test("reopening one of its Done tasks makes it Ready, and says where it stays hidden", async () => {
    const browser = await newAccount("project-later-reopen@example.com");
    const { id } = await aProject(browser, "Move house");
    const taskId = await insertTask(browser, {
      words: "Finished earlier",
      state: "done",
      projectId: id,
      withPlace: true,
      readySince: new Date("2026-12-13T08:00:00Z"),
    });
    await moveProjectHere(browser, id, { from: "active", to: "later" });

    const reopened = await server.inject({
      method: "POST",
      url: `/api/tasks/${taskId}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), to: "ready" },
    });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json()).toMatchObject({
      id: taskId,
      state: "ready",
      projectId: id,
      projectName: "Move house",
      hiddenIn: "Move house",
      leftProject: null,
    });
    expect((await listsOn(browser)).ready).toEqual([]);
  });
});

describe("AC-004.8 finishing and reopening a project", () => {
  test("finishing asks with the counts, marks them all done, and reopening leaves them done", async () => {
    const browser = await newAccount("project-finish@example.com");
    const { id } = await aProject(browser, "Move house");
    const readyId = await insertTask(browser, {
      words: "Ready one",
      state: "ready",
      projectId: id,
    });
    const otherReadyId = await insertTask(browser, {
      words: "Ready two",
      state: "ready",
      projectId: id,
    });
    const laterId = await insertTask(browser, { words: "Kept", state: "later", projectId: id });
    const doneId = await insertTask(browser, {
      words: "Already done",
      state: "done",
      projectId: id,
    });
    await insertTask(browser, { words: "In Trash", state: "trashed", projectId: id });

    const question = await moveProjectHere(browser, id, { from: "active", to: "finished" });
    expect(question.statusCode).toBe(409);
    expect(question.json()).toEqual({ code: "choose", counts: { tasks: 3, done: 0 } });
    expect((await projectHere(browser, id)).json().state).toBe("active");

    const finished = await moveProjectHere(browser, id, {
      from: "active",
      to: "finished",
      tasks: "finish",
    });
    expect(finished.statusCode).toBe(200);
    expect(finished.json()).toMatchObject({ id, state: "finished" });

    const tasks = (await projectHere(browser, id)).json().tasks as { id: string; state: string }[];
    expect(tasks.map((task) => task.state)).toEqual(["done", "done", "done", "done"]);
    const ids = tasks.map((task) => task.id);
    expect(ids.sort()).toEqual([doneId, laterId, otherReadyId, readyId].sort());
    // Four tasks, and the finished project itself.
    expect((await listsOn(browser)).counts.done).toBe(5);

    // Reopen makes it active; the tasks marked done stay done.
    const reopened = await moveProjectHere(browser, id, { from: "finished", to: "active" });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json()).toMatchObject({ state: "active" });
    expect(
      (await projectHere(browser, id)).json().tasks.map((task: { state: string }) => task.state),
    ).toEqual(["done", "done", "done", "done"]);
  });

  test("keeping them leaves them where they were, without a project", async () => {
    const browser = await newAccount("project-finish-keep@example.com");
    const { id } = await aProject(browser, "Move house");
    const readyId = await insertTask(browser, {
      words: "Ready one",
      state: "ready",
      projectId: id,
    });
    const laterId = await insertTask(browser, { words: "Kept", state: "later", projectId: id });

    const finished = await moveProjectHere(browser, id, {
      from: "active",
      to: "finished",
      tasks: "keep",
    });
    expect(finished.statusCode).toBe(200);
    expect((await projectHere(browser, id)).json().tasks).toEqual([]);

    const counts = (await listsOn(browser)).counts;
    expect(counts).toMatchObject({ later: 1, done: 1 });
    const later = (await listsOn(browser)).later as { id: string; projectId: string | null }[];
    expect(later.map((task) => [task.id, task.projectId])).toEqual([[laterId, null]]);
    const ready = (await listsOn(browser)).ready as { id: string; projectId: string | null }[];
    expect(ready.map((task) => [task.id, task.projectId])).toEqual([[readyId, null]]);
  });

  test("with nothing unfinished it finishes at once", async () => {
    const browser = await newAccount("project-finish-easy@example.com");
    const { id } = await aProject(browser, "Move house");
    await insertTask(browser, { words: "Already done", state: "done", projectId: id });

    const finished = await moveProjectHere(browser, id, { from: "active", to: "finished" });
    expect(finished.statusCode).toBe(200);
    expect(finished.json()).toMatchObject({ state: "finished" });
  });

  test("a step added between the question and the answer is finished too", async () => {
    const browser = await newAccount("project-finish-race@example.com");
    const { id } = await aProject(browser, "Move house");
    await insertTask(browser, { words: "First step", state: "ready", projectId: id });

    const question = await moveProjectHere(browser, id, { from: "active", to: "finished" });
    expect(question.json().counts).toEqual({ tasks: 1, done: 0 });

    const placeId = await aPlace(browser);
    await addStepHere(browser, id, { words: "A step at the same moment", placeId });

    const finished = await moveProjectHere(browser, id, {
      from: "active",
      to: "finished",
      tasks: "finish",
    });
    expect(finished.statusCode).toBe(200);
    expect((await listsOn(browser)).ready).toEqual([]);
    expect((await listsOn(browser)).counts.done).toBe(3);
  });

  test("reopening or restoring an unfinished task brings it back without the project", async () => {
    const browser = await newAccount("project-finish-left@example.com");
    const { id } = await aProject(browser, "Move house");
    const doneId = await insertTask(browser, {
      words: "Done earlier",
      state: "done",
      projectId: id,
      withPlace: true,
      readySince: new Date("2026-12-13T08:00:00Z"),
    });
    const trashedId = await insertTask(browser, {
      words: "Trashed earlier",
      state: "trashed",
      projectId: id,
      withPlace: true,
    });
    await moveProjectHere(browser, id, { from: "active", to: "finished" });

    const reopened = await server.inject({
      method: "POST",
      url: `/api/tasks/${doneId}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), to: "ready" },
    });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json()).toMatchObject({
      id: doneId,
      projectId: null,
      leftProject: "Move house",
    });

    const trashed = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["last_change_id", "state_before_trash"])
      .where("id", "=", trashedId)
      .executeTakeFirstOrThrow();
    const restored = await server.inject({
      method: "POST",
      url: `/api/tasks/${trashedId}/restore`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: trashed.last_change_id },
    });
    expect(restored.statusCode).toBe(200);
    expect(restored.json()).toMatchObject({
      placeReplaced: false,
      leftProject: "Move house",
      hiddenIn: null,
    });
    expect(restored.json().task.projectId).toBeNull();
  });

  test("a choice that isn't one changes nothing", async () => {
    const browser = await newAccount("project-finish-bad-choice@example.com");
    const { id } = await aProject(browser, "Move house");
    const taskId = await insertTask(browser, { words: "Ready one", state: "ready", projectId: id });

    const refused = await moveProjectHere(browser, id, {
      from: "active",
      to: "finished",
      tasks: "delete",
    });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toEqual({ code: "invalid", fields: { tasks: "invalid" } });
    expect((await projectHere(browser, id)).json().state).toBe("active");
    expect(
      (await projectHere(browser, id)).json().tasks.map((task: { id: string }) => task.id),
    ).toEqual([taskId]);
  });
});

function restoreProjectHere(browser: Browser, id: string, changeId = uuidv7()) {
  return server.inject({
    method: "POST",
    url: `/api/projects/${id}/restore`,
    headers: headersOf(browser),
    payload: { changeId },
  });
}

async function restoreTaskHere(browser: Browser, id: string) {
  const task = await real
    .as("owner")
    .selectFrom("tasks")
    .select("last_change_id")
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/restore`,
    headers: headersOf(browser),
    payload: { changeId: uuidv7(), undoes: task.last_change_id },
  });
}

describe("AC-004.10 deleting and restoring a project", () => {
  test("deleting asks with the counts, and Delete them too lists the project before its tasks", async () => {
    const browser = await newAccount("project-delete@example.com");
    const { id } = await aProject(browser, "Move house");
    const readyId = await insertTask(browser, { words: "Ready", state: "ready", projectId: id });
    const laterId = await insertTask(browser, { words: "Kept", state: "later", projectId: id });
    const doneId = await insertTask(browser, { words: "Done", state: "done", projectId: id });
    const trashedEarlier = await insertTask(browser, {
      words: "Trashed earlier",
      state: "trashed",
      projectId: id,
      trashedAt: new Date("2026-12-12T09:00:00Z"),
    });

    const question = await moveProjectHere(browser, id, { from: "active", to: "trashed" });
    expect(question.statusCode).toBe(409);
    expect(question.json()).toEqual({ code: "choose", counts: { tasks: 3, done: 1 } });

    const deleted = await moveProjectHere(browser, id, {
      from: "active",
      to: "trashed",
      tasks: "delete",
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toMatchObject({ id, state: "trashed" });

    const trash = (await listsOn(browser)).counts;
    expect(trash.trashed).toBe(5);
    const rows = (
      await server.inject({
        method: "GET",
        url: "/api/tasks?state=trashed",
        headers: headersOf(browser),
      })
    ).json() as {
      kind: string;
      id: string;
      trashedWithProject: boolean;
      projectId: string | null;
    }[];
    expect(rows.map((row) => row.kind)).toEqual(["project", "task", "task", "task", "task"]);
    const flagged = rows.filter((row) => row.id !== id && row.id !== trashedEarlier);
    expect(flagged.map((row) => row.id).sort()).toEqual([readyId, laterId, doneId].sort());
    expect(flagged.every((row) => row.trashedWithProject)).toBe(true);
    expect(rows.find((row) => row.id === trashedEarlier)?.trashedWithProject).toBe(false);
  });

  test("restoring brings back only the tasks deleted with it, as they were", async () => {
    const browser = await newAccount("project-restore@example.com");
    const { id } = await aProject(browser, "Move house");
    const readyId = await insertTask(browser, {
      words: "Ready",
      state: "ready",
      projectId: id,
      readySince: new Date("2026-12-13T08:00:00Z"),
    });
    const laterId = await insertTask(browser, { words: "Kept", state: "later", projectId: id });
    const doneId = await insertTask(browser, { words: "Done", state: "done", projectId: id });
    const trashedEarlier = await insertTask(browser, {
      words: "Trashed earlier",
      state: "trashed",
      projectId: id,
      trashedAt: new Date("2026-12-12T09:00:00Z"),
    });
    await moveProjectHere(browser, id, { from: "active", to: "trashed", tasks: "delete" });

    const restored = await restoreProjectHere(browser, id);
    expect(restored.statusCode).toBe(200);
    expect(restored.json()).toEqual({
      project: expect.objectContaining({ id, state: "active" }),
      placesReplaced: 0,
      returned: 0,
    });

    const body = (await projectHere(browser, id)).json() as {
      tasks: { id: string; state: string }[];
    };
    expect(body.tasks.map((task) => [task.id, task.state])).toEqual([
      [readyId, "ready"],
      [laterId, "later"],
      [doneId, "done"],
    ]);
    // The task trashed before the project stays in Trash.
    const stillTrashed = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["state", "trashed_with_project"])
      .where("id", "=", trashedEarlier)
      .executeTakeFirstOrThrow();
    expect(stillTrashed).toEqual({ state: "trashed", trashed_with_project: false });
  });

  test("a task restored alone first doesn't come back with the project", async () => {
    const browser = await newAccount("project-restore-alone@example.com");
    const { id } = await aProject(browser, "Move house");
    const aloneId = await insertTask(browser, {
      words: "Restored alone",
      state: "ready",
      projectId: id,
    });
    const otherId = await insertTask(browser, {
      words: "Stays with it",
      state: "ready",
      projectId: id,
    });
    await moveProjectHere(browser, id, { from: "active", to: "trashed", tasks: "delete" });

    const alone = await restoreTaskHere(browser, aloneId);
    expect(alone.statusCode).toBe(200);
    expect(alone.json()).toMatchObject({ leftProject: "Move house", hiddenIn: null });
    expect(alone.json().task.projectId).toBeNull();

    await restoreProjectHere(browser, id);
    const tasks = (await projectHere(browser, id)).json().tasks as { id: string }[];
    expect(tasks.map((task) => task.id)).toEqual([otherId]);
    const aloneNow = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["state", "project_id"])
      .where("id", "=", aloneId)
      .executeTakeFirstOrThrow();
    expect(aloneNow).toEqual({ state: "ready", project_id: null });
  });

  test("keeping them leaves them without a project, and Trash holds only the project", async () => {
    const browser = await newAccount("project-delete-keep@example.com");
    const { id } = await aProject(browser, "Move house");
    const readyId = await insertTask(browser, { words: "Ready", state: "ready", projectId: id });

    const deleted = await moveProjectHere(browser, id, {
      from: "active",
      to: "trashed",
      tasks: "keep",
    });
    expect(deleted.statusCode).toBe(200);

    const task = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["state", "project_id", "trashed_with_project"])
      .where("id", "=", readyId)
      .executeTakeFirstOrThrow();
    expect(task).toEqual({ state: "ready", project_id: null, trashed_with_project: false });
    expect((await listsOn(browser)).counts.trashed).toBe(1);
  });

  test("after 30 days it is not found, and the purge takes it and no other task", async () => {
    const browser = await newAccount("project-purge@example.com");
    const { id } = await aProject(browser, "Move house");
    const withIt = await insertTask(browser, {
      words: "Deleted with it",
      state: "ready",
      projectId: id,
    });
    const active = await insertTask(browser, { words: "Still moving", state: "ready" });
    const recentTrash = await insertTask(browser, {
      words: "Trashed just now",
      state: "trashed",
      // A day before the purge, so it must stay.
      trashedAt: new Date(clock.getTime() + 30 * 24 * 60 * 60 * 1000),
    });
    const oldTrash = await insertTask(browser, {
      words: "Trashed long ago",
      state: "trashed",
      trashedAt: new Date(clock.getTime() - 40 * 24 * 60 * 60 * 1000),
    });

    const deletedAt = new Date("2026-12-13T09:00:00Z");
    clock = deletedAt;
    await moveProjectHere(browser, id, { from: "active", to: "trashed", tasks: "delete" });

    const tooLate = new Date(deletedAt.getTime() + 31 * 24 * 60 * 60 * 1000);
    clock = tooLate;
    // The session ended with the clock jump, so sign in again before asking.
    const signIn = await server.inject({
      method: "POST",
      url: "/api/session",
      headers: { origin },
      payload: { email: "project-purge@example.com", password: "correct horse" },
    });
    const token = signIn.cookies.find(({ name }) => name === cookieName)?.value;
    if (!token) throw new Error("sign-in sent no cookie");
    const later = { token, accountId: browser.accountId };
    const expired = await restoreProjectHere(later, id);
    expect(expired.statusCode).toBe(404);
    expect(expired.json()).toEqual({ code: "not_found" });

    await purgeTrash(database, tooLate);

    const left = await real
      .as("owner")
      .selectFrom("tasks")
      .select("id")
      .where("id", "in", [withIt, active, recentTrash, oldTrash])
      .execute();
    expect(left.map((row) => row.id).sort()).toEqual([active, recentTrash].sort());
    const projectLeft = await real
      .as("owner")
      .selectFrom("projects")
      .select("id")
      .where("id", "=", id)
      .execute();
    expect(projectLeft).toEqual([]);
    clock = new Date("2026-12-13T09:00:00Z");
  });

  test("another account can't read, restore or delete it", async () => {
    const owner = await newAccount("project-trash-owner@example.com");
    const other = await newAccount("project-trash-other@example.com");
    const { id } = await aProject(owner, "Move house");
    await moveProjectHere(owner, id, { from: "active", to: "trashed" });

    expect((await projectHere(other, id)).statusCode).toBe(404);
    const restored = await restoreProjectHere(other, id);
    expect(restored.statusCode).toBe(404);
    const stillTrashed = await real
      .as("owner")
      .selectFrom("projects")
      .select("state")
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    expect(stillTrashed.state).toBe("trashed");
    expect((await listHere(other)).json()).toEqual([]);
  });
});

async function aLooseEnd(browser: Browser, words: string): Promise<string> {
  const id = uuidv7();
  const answer = await server.inject({
    method: "POST",
    url: "/api/tasks",
    headers: headersOf(browser),
    payload: { id, words },
  });
  expect(answer.statusCode).toBe(201);
  return id;
}

function sortHere(
  browser: Browser,
  id: string,
  card: {
    changeId?: string;
    words?: string;
    placeId: string;
    project?: { id: string; name?: string };
  },
) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/sort`,
    headers: headersOf(browser),
    payload: {
      changeId: card.changeId ?? uuidv7(),
      words: card.words ?? "Call the plumber",
      placeId: card.placeId,
      ...(card.project === undefined ? {} : { project: card.project }),
    },
  });
}

function moveHere(
  browser: Browser,
  id: string,
  move: {
    changeId?: string;
    to: string;
    placeId?: string;
    withWhom?: string;
    project?: { id: string; name?: string };
  },
) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/move`,
    headers: headersOf(browser),
    payload: {
      changeId: move.changeId ?? uuidv7(),
      to: move.to,
      ...(move.placeId === undefined ? {} : { placeId: move.placeId }),
      ...(move.withWhom === undefined ? {} : { withWhom: move.withWhom }),
      ...(move.project === undefined ? {} : { project: move.project }),
    },
  });
}

async function undoCardHere(browser: Browser, id: string, undoes: string) {
  return server.inject({
    method: "POST",
    url: `/api/tasks/${id}/undo-card`,
    headers: headersOf(browser),
    payload: { changeId: uuidv7(), undoes },
  });
}

async function projectNames(browser: Browser): Promise<string[]> {
  return ((await listHere(browser)).json() as { name: string }[]).map((project) => project.name);
}

describe("AC-004.4 a card's project", () => {
  test("a card can join an existing project, and Ready says its name", async () => {
    const browser = await newAccount("card-existing@example.com");
    const placeId = await aPlace(browser);
    const { id: projectId } = await aProject(browser, "Move house");
    const taskId = await aLooseEnd(browser, "Call the plumber");

    const sorted = await sortHere(browser, taskId, {
      placeId,
      project: { id: projectId },
    });
    expect(sorted.statusCode).toBe(200);
    expect(sorted.json()).toMatchObject({ projectId, projectName: "Move house" });

    const ready = await server.inject({
      method: "GET",
      url: "/api/tasks?state=ready",
      headers: headersOf(browser),
    });
    expect(ready.json()).toEqual([
      expect.objectContaining({ id: taskId, projectId, projectName: "Move house" }),
    ]);
  });

  test("a card for someone else can join a project too", async () => {
    const browser = await newAccount("card-someone@example.com");
    const { id: projectId } = await aProject(browser, "Move house");
    const taskId = await aLooseEnd(browser, "Ask the landlord");

    // AC-004.4: the Project field is on the card for Me and for Someone else alike.
    const handedOver = await moveHere(browser, taskId, {
      to: "with_others",
      withWhom: "Sam",
      project: { id: projectId },
    });
    expect(handedOver.statusCode).toBe(200);

    const project = await server.inject({
      method: "GET",
      url: `/api/projects/${projectId}`,
      headers: headersOf(browser),
    });
    const detail = project.json<{ tasks: { id: string; state: string }[] }>();
    expect(detail.tasks.map((task) => `${task.state}:${task.id}`)).toEqual([
      `with_others:${taskId}`,
    ]);
  });

  test("a card can make a project, and the card's ID is kept by retries", async () => {
    const browser = await newAccount("card-new@example.com");
    const placeId = await aPlace(browser);
    const taskId = await aLooseEnd(browser, "Call the plumber");
    const projectId = uuidv7();
    const changeId = uuidv7();

    const sorted = await sortHere(browser, taskId, {
      changeId,
      placeId,
      project: { id: projectId, name: "Call the plumber" },
    });
    expect(sorted.statusCode).toBe(200);
    expect(sorted.json()).toMatchObject({ projectId, projectName: "Call the plumber" });
    expect(await projectNames(browser)).toEqual(["Call the plumber"]);

    // A retry with a new name renames only the project this card made.
    const renamed = await sortHere(browser, taskId, {
      changeId,
      placeId,
      project: { id: projectId, name: "Fix the kitchen" },
    });
    expect(renamed.statusCode).toBe(200);
    expect(await projectNames(browser)).toEqual(["Fix the kitchen"]);
  });

  test("a project that is no longer active is refused, and the card stays filled in", async () => {
    const browser = await newAccount("card-inactive@example.com");
    const placeId = await aPlace(browser);
    const { id: projectId } = await aProject(browser, "Move house");
    await moveProjectHere(browser, projectId, { from: "active", to: "later" });
    const taskId = await aLooseEnd(browser, "Call the plumber");

    const refused = await sortHere(browser, taskId, { placeId, project: { id: projectId } });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({ code: "project_not_active" });

    const task = await real
      .as("owner")
      .selectFrom("tasks")
      .select(["state", "project_id"])
      .where("id", "=", taskId)
      .executeTakeFirstOrThrow();
    expect(task).toEqual({ state: "unsorted", project_id: null });
  });

  test("a project that doesn't exist and has no name is not found", async () => {
    const browser = await newAccount("card-missing@example.com");
    const placeId = await aPlace(browser);
    const taskId = await aLooseEnd(browser, "Call the plumber");

    const refused = await sortHere(browser, taskId, { placeId, project: { id: uuidv7() } });
    expect(refused.statusCode).toBe(404);
    expect(refused.json()).toEqual({ code: "project_not_found" });
  });

  test("a retry with another project, or none, removes the one the card made", async () => {
    const browser = await newAccount("card-retry@example.com");
    const placeId = await aPlace(browser);
    const taskId = await aLooseEnd(browser, "Call the plumber");
    const changeId = uuidv7();
    const first = uuidv7();
    await sortHere(browser, taskId, {
      changeId,
      placeId,
      project: { id: first, name: "First try" },
    });

    const second = uuidv7();
    const moved = await sortHere(browser, taskId, {
      changeId,
      placeId,
      project: { id: second, name: "Second try" },
    });
    expect(moved.statusCode).toBe(200);
    expect(moved.json()).toMatchObject({ projectId: second, projectName: "Second try" });
    expect(await projectNames(browser)).toEqual(["Second try"]);

    const none = await sortHere(browser, taskId, { changeId, placeId });
    expect(none.statusCode).toBe(200);
    expect(none.json()).toMatchObject({ projectId: null, projectName: null });
    expect(await projectNames(browser)).toEqual([]);
  });

  test("the quick buttons keep the project, and Delete ignores it", async () => {
    const browser = await newAccount("card-quick@example.com");
    const placeId = await aPlace(browser);
    const laterTask = await aLooseEnd(browser, "Keep this");
    const laterProject = uuidv7();
    const keptChange = uuidv7();
    const kept = await moveHere(browser, laterTask, {
      changeId: keptChange,
      to: "later",
      placeId,
      project: { id: laterProject, name: "Later project" },
    });
    expect(kept.statusCode).toBe(200);
    expect(kept.json()).toMatchObject({ projectId: laterProject });

    // A repeat of the same change answers the same, project name and all (AC-004.4).
    const keptAgain = await moveHere(browser, laterTask, {
      changeId: keptChange,
      to: "later",
      placeId,
      project: { id: laterProject, name: "Later project" },
    });
    expect(keptAgain.statusCode).toBe(200);
    expect(keptAgain.json()).toMatchObject({
      projectId: laterProject,
      projectName: "Later project",
    });

    const doneTask = await aLooseEnd(browser, "Finish this");
    const doneProject = uuidv7();
    const done = await moveHere(browser, doneTask, {
      to: "done",
      project: { id: doneProject, name: "Done project" },
    });
    expect(done.statusCode).toBe(200);
    expect(done.json()).toMatchObject({ projectId: doneProject });

    const deletedTask = await aLooseEnd(browser, "Delete this");
    const ignoredProject = uuidv7();
    const deleted = await moveHere(browser, deletedTask, {
      to: "trashed",
      project: { id: ignoredProject, name: "Never made" },
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toMatchObject({ projectId: null });

    expect(await projectNames(browser)).toEqual(["Done project", "Later project"]);
  });

  test("Undo removes the project the card made, and the card gets it back", async () => {
    const browser = await newAccount("card-undo@example.com");
    const placeId = await aPlace(browser);
    const taskId = await aLooseEnd(browser, "Call the plumber");
    const projectId = uuidv7();
    const changeId = uuidv7();
    await sortHere(browser, taskId, {
      changeId,
      placeId,
      project: { id: projectId, name: "Made by the card" },
    });

    const undone = await undoCardHere(browser, taskId, changeId);
    expect(undone.statusCode).toBe(200);
    expect(undone.json()).toEqual({
      id: taskId,
      words: "Call the plumber",
      project: null,
      projectKept: false,
    });
    expect(await projectNames(browser)).toEqual([]);
  });

  test("Undo keeps the project when something else is in it, or it changed since", async () => {
    const browser = await newAccount("card-undo-kept@example.com");
    const placeId = await aPlace(browser);
    const projectId = uuidv7();
    const first = await aLooseEnd(browser, "First");
    const firstChange = uuidv7();
    await sortHere(browser, first, {
      changeId: firstChange,
      placeId,
      project: { id: projectId, name: "Shared" },
    });

    // A second card joins the same project with its own change ID.
    const second = await aLooseEnd(browser, "Second");
    await sortHere(browser, second, { placeId, project: { id: projectId } });

    const shared = await undoCardHere(browser, first, firstChange);
    expect(shared.statusCode).toBe(200);
    expect(shared.json()).toMatchObject({
      projectKept: true,
      project: { id: projectId, name: "Shared" },
    });
    expect(await projectNames(browser)).toEqual(["Shared"]);

    // And a project renamed since is kept too.
    const third = await aLooseEnd(browser, "Third");
    const thirdChange = uuidv7();
    const changed = uuidv7();
    await sortHere(browser, third, {
      changeId: thirdChange,
      placeId,
      project: { id: changed, name: "Changed since" },
    });
    await server.inject({
      method: "PATCH",
      url: `/api/projects/${changed}`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), name: "Renamed" },
    });
    const kept = await undoCardHere(browser, third, thirdChange);
    expect(kept.statusCode).toBe(200);
    expect(kept.json()).toMatchObject({ projectKept: true, project: { id: changed } });
  });
});
