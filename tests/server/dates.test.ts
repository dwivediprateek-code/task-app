import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import type { TaskState } from "../../src/server/db/tables.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const cookieName = "__Host-taskapp-preview";

let real: TestDatabase;
let owner: ReturnType<TestDatabase["as"]>;
let database: Database;
let server: Awaited<ReturnType<typeof buildServer>>;
let clock = new Date("2026-12-14T09:00:00Z");

beforeAll(async () => {
  real = await createTestDatabase();
  owner = real.as("owner");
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
  const places = await owner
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

async function insertTask(
  browser: Browser,
  values: {
    words: string;
    state: TaskState;
    note?: string;
    place_id?: string | null;
    ready_since?: Date | null;
    done_at?: Date | null;
    with_whom?: string | null;
    handed_over_on?: string | null;
    state_before_trash?: TaskState | null;
    trashed_at?: Date | null;
    trashed_with_project?: boolean;
    project_id?: string | null;
    due_on?: string | null;
    bring_back_on?: string | null;
    created_at?: Date;
  },
): Promise<string> {
  const id = uuidv7();
  await owner
    .insertInto("tasks")
    .values({
      id,
      account_id: browser.accountId,
      words: values.words,
      note: values.note ?? "",
      state: values.state,
      place_id: values.place_id ?? null,
      ready_since: values.ready_since ?? null,
      done_at: values.done_at ?? null,
      last_change_id: uuidv7(),
      words_before_sort: null,
      note_before_sort: null,
      with_whom: values.with_whom ?? null,
      handed_over_on: values.handed_over_on ?? null,
      state_before_trash: values.state_before_trash ?? null,
      trashed_at: values.trashed_at ?? null,
      project_id: values.project_id ?? null,
      trashed_with_project: values.trashed_with_project ?? false,
      due_on: values.due_on ?? null,
      bring_back_on: values.bring_back_on ?? null,
      created_at: values.created_at ?? clock,
      updated_at: clock,
    })
    .execute();
  return id;
}

async function insertProject(
  browser: Browser,
  values: { name: string; state: "active" | "later" | "finished" | "trashed" },
): Promise<string> {
  const id = uuidv7();
  await owner
    .insertInto("projects")
    .values({
      id,
      account_id: browser.accountId,
      name: values.name,
      done_when: "",
      state: values.state,
      state_before_trash: values.state === "trashed" ? "active" : null,
      finished_at: values.state === "finished" ? clock : null,
      trashed_at: values.state === "trashed" ? clock : null,
      last_change_id: uuidv7(),
      created_at: clock,
      updated_at: clock,
    })
    .execute();
  return id;
}

async function rowOf(id: string) {
  return owner.selectFrom("tasks").selectAll().where("id", "=", id).executeTakeFirstOrThrow();
}

async function lists(browser: Browser) {
  return server.inject({
    method: "GET",
    url: "/api/tasks?state=unsorted",
    headers: headersOf(browser),
  });
}

beforeEach(() => {
  clock = new Date("2026-12-14T09:00:00Z");
});

describe("AC-005.4 a Later task comes back when its day starts", () => {
  test("it waits until the day starts, then becomes a loose end with a note line", async () => {
    const browser = await newAccount("come-back@example.com");
    const project = await insertProject(browser, { name: "Garden fence", state: "active" });
    const id = await insertTask(browser, {
      words: "Fix the gate",
      note: "Ask about the hinge.",
      state: "later",
      project_id: project,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-15",
      created_at: new Date("2026-12-01T09:00:00Z"),
    });

    const before = await lists(browser);
    expect(before.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({ state: "later", bring_back_on: "2026-12-15" });

    clock = new Date("2026-12-15T00:00:01Z");
    const after = await lists(browser);
    expect(after.statusCode).toBe(200);

    const row = await rowOf(id);
    expect(row).toMatchObject({
      state: "unsorted",
      place_id: null,
      project_id: null,
      due_on: null,
      bring_back_on: null,
      last_change_id: null,
      words_before_sort: null,
      note_before_sort: null,
    });
    // Its old position comes from the caught moment, which is never touched.
    expect(row.created_at).toEqual(new Date("2026-12-01T09:00:00Z"));
    expect(row.note).toBe("Was due 20 Jan 2027, in project Garden fence\n\nAsk about the hinge.");
  });

  test("it happens once, even when several requests arrive together", async () => {
    const browser = await newAccount("same-moment@example.com");
    const ids: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      ids.push(
        await insertTask(browser, {
          words: `Waiting ${index}`,
          note: "A note.",
          state: "later",
          due_on: "2027-01-20",
          bring_back_on: "2026-12-14",
        }),
      );
    }

    const answers = await Promise.all(Array.from({ length: 5 }, () => lists(browser)));
    for (const answer of answers) expect(answer.statusCode).toBe(200);

    for (const id of ids) {
      const row = await rowOf(id);
      expect(row.state).toBe("unsorted");
      // The line is added once, so no request did the work twice.
      expect(row.note).toBe("Was due 20 Jan 2027\n\nA note.");
    }
  });

  test("it still happens after days off", async () => {
    const browser = await newAccount("days-off@example.com");
    const id = await insertTask(browser, {
      words: "After the weekend",
      state: "later",
      bring_back_on: "2026-12-15",
    });

    clock = new Date("2026-12-18T08:00:00Z");
    await lists(browser);
    expect((await rowOf(id)).state).toBe("unsorted");
  });

  test("a task in a Later project waits for the project", async () => {
    const browser = await newAccount("later-project@example.com");
    const project = await insertProject(browser, { name: "Garden jobs", state: "later" });
    const id = await insertTask(browser, {
      words: "Hidden until later",
      state: "later",
      project_id: project,
      bring_back_on: "2026-12-14",
    });

    clock = new Date("2026-12-20T09:00:00Z");
    await lists(browser);
    expect(await rowOf(id)).toMatchObject({
      state: "later",
      project_id: project,
      bring_back_on: "2026-12-14",
    });
  });

  test("another account's later task is untouched", async () => {
    const mine = await newAccount("mine@example.com");
    const theirs = await newAccount("theirs@example.com");
    const id = await insertTask(theirs, {
      words: "Not mine",
      state: "later",
      bring_back_on: "2026-12-14",
    });

    clock = new Date("2026-12-20T09:00:00Z");
    await lists(mine);
    expect((await rowOf(id)).state).toBe("later");
  });

  test("an undo from before it came back says it changed", async () => {
    const browser = await newAccount("undo-after@example.com");
    const before = uuidv7();
    const id = await insertTask(browser, {
      words: "Kept later",
      state: "later",
      bring_back_on: "2026-12-14",
    });
    await owner.updateTable("tasks").set({ last_change_id: before }).where("id", "=", id).execute();

    clock = new Date("2026-12-15T09:00:00Z");
    await lists(browser);

    const answer = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/undo-card`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: before },
    });
    expect(answer.statusCode).toBe(409);
    expect(answer.json()).toEqual({ code: "changed" });
    expect((await rowOf(id)).state).toBe("unsorted");
  });
});

describe("AC-005.11 the day is the account's, not the computer's", () => {
  test("midnight in Cairo starts the day 22 hours into the UTC day", async () => {
    const browser = await newAccount("cairo@example.com", "Africa/Cairo");
    const id = await insertTask(browser, {
      words: "Cairo midnight",
      state: "later",
      bring_back_on: "2026-12-15",
    });

    // 23:59 on the 14th in Cairo.
    clock = new Date("2026-12-14T21:59:00Z");
    await lists(browser);
    expect((await rowOf(id)).state).toBe("later");

    // 00:00:01 on the 15th in Cairo.
    clock = new Date("2026-12-14T22:00:01Z");
    await lists(browser);
    expect((await rowOf(id)).state).toBe("unsorted");
  });

  test("the days the clocks change are still one day each", async () => {
    const browser = await newAccount("london@example.com", "Europe/London");
    const spring = await insertTask(browser, {
      words: "Spring forward",
      state: "later",
      bring_back_on: "2026-03-29",
    });
    const autumn = await insertTask(browser, {
      words: "Fall back",
      state: "later",
      bring_back_on: "2026-10-25",
    });

    clock = new Date("2026-03-29T00:00:30Z");
    await lists(browser);
    expect((await rowOf(spring)).state).toBe("unsorted");
    expect((await rowOf(autumn)).state).toBe("later");

    clock = new Date("2026-10-25T00:00:30Z");
    await lists(browser);
    expect((await rowOf(autumn)).state).toBe("unsorted");
  });

  test("every answer says which day the server thinks it is", async () => {
    const browser = await newAccount("header@example.com", "Pacific/Kiritimati");
    // 09:00 UTC is 23:00 where the day starts first; 10:00 is the next day.
    clock = new Date("2026-12-14T10:00:00Z");
    const answer = await lists(browser);
    expect(answer.headers["taskapp-today"]).toBe("2026-12-15");
  });

  test("a project's route also brings tasks back", async () => {
    const browser = await newAccount("project-route@example.com");
    const id = await insertTask(browser, {
      words: "Waiting",
      state: "later",
      bring_back_on: "2026-12-14",
    });
    clock = new Date("2026-12-15T09:00:00Z");
    const answer = await server.inject({
      method: "GET",
      url: "/api/projects",
      headers: headersOf(browser),
    });
    expect(answer.statusCode).toBe(200);
    expect((await rowOf(id)).state).toBe("unsorted");
  });
});

describe("AC-005.2 and AC-005.7 dates while sorting", () => {
  async function looseEnd(browser: Browser, words = "A loose end"): Promise<string> {
    const id = uuidv7();
    const answer = await server.inject({
      method: "POST",
      url: "/api/tasks",
      headers: headersOf(browser),
      payload: { id, words, note: "" },
    });
    expect(answer.statusCode).toBe(201);
    return id;
  }

  function sortHere(browser: Browser, id: string, payload: Record<string, unknown>) {
    return server.inject({
      method: "POST",
      url: `/api/tasks/${id}/sort`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), words: "A loose end", ...payload },
    });
  }

  function moveHere(browser: Browser, id: string, payload: Record<string, unknown>) {
    return server.inject({
      method: "POST",
      url: `/api/tasks/${id}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), ...payload },
    });
  }

  test("File it for Me keeps both dates", async () => {
    const browser = await newAccount("card-both@example.com");
    const id = await looseEnd(browser);
    const answer = await sortHere(browser, id, {
      words: "A loose end",
      placeId: browser.places[0],
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
    });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({ dueOn: "2027-01-20" });
    expect(await rowOf(id)).toMatchObject({
      state: "ready",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
  });

  test("File it for Someone else keeps the due date and refuses a bring back", async () => {
    const browser = await newAccount("card-someone@example.com");
    const id = await looseEnd(browser);
    const refused = await sortHere(browser, id, {
      words: "A loose end",
      withWhom: "Sam",
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
    });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toEqual({
      code: "invalid",
      fields: { bringBackOn: "not_allowed" },
    });
    expect((await rowOf(id)).state).toBe("unsorted");

    const filed = await sortHere(browser, id, {
      words: "A loose end",
      withWhom: "Sam",
      dueOn: "2027-01-20",
    });
    expect(filed.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      state: "with_others",
      with_whom: "Sam",
      due_on: "2027-01-20",
      bring_back_on: null,
    });
  });

  test("Keep for later and Already done keep both dates", async () => {
    const browser = await newAccount("card-quiet@example.com");
    const laterId = await looseEnd(browser, "Kept");
    const later = await moveHere(browser, laterId, {
      to: "later",
      words: "Kept",
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
    });
    expect(later.statusCode).toBe(200);
    expect(await rowOf(laterId)).toMatchObject({
      state: "later",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });

    const doneId = await looseEnd(browser, "Already done");
    const done = await moveHere(browser, doneId, {
      to: "done",
      words: "Already done",
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
    });
    expect(done.statusCode).toBe(200);
    expect(await rowOf(doneId)).toMatchObject({
      state: "done",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
  });

  test("Delete ignores the dates", async () => {
    const browser = await newAccount("card-delete@example.com");
    const id = await looseEnd(browser);
    const answer = await moveHere(browser, id, {
      to: "trashed",
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
    });
    expect(answer.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({ state: "trashed", due_on: null, bring_back_on: null });
  });

  test("a retry with other dates saves the new ones", async () => {
    const browser = await newAccount("card-retry@example.com");
    const id = await looseEnd(browser);
    const changeId = uuidv7();
    const first = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/sort`,
      headers: headersOf(browser),
      payload: {
        changeId,
        words: "A loose end",
        placeId: browser.places[0],
        dueOn: "2027-01-20",
        bringBackOn: "2026-12-20",
      },
    });
    expect(first.statusCode).toBe(200);

    const again = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/sort`,
      headers: headersOf(browser),
      payload: {
        changeId,
        words: "A loose end",
        placeId: browser.places[0],
        dueOn: "2027-02-01",
        bringBackOn: "2026-12-24",
      },
    });
    expect(again.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      due_on: "2027-02-01",
      bring_back_on: "2026-12-24",
    });
  });

  test("Undo removes both dates", async () => {
    const browser = await newAccount("card-undo@example.com");
    const id = await looseEnd(browser);
    const changeId = uuidv7();
    await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/sort`,
      headers: headersOf(browser),
      payload: {
        changeId,
        words: "A loose end",
        placeId: browser.places[0],
        dueOn: "2027-01-20",
        bringBackOn: "2026-12-20",
      },
    });
    const undo = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/undo-card`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: changeId },
    });
    expect(undo.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      state: "unsorted",
      due_on: null,
      bring_back_on: null,
    });
  });

  test("each refusal says which field, and nothing is saved", async () => {
    const browser = await newAccount("card-refusals@example.com");
    const id = await looseEnd(browser);
    const placeId = browser.places[0];

    const notADay = await sortHere(browser, id, {
      words: "A loose end",
      placeId,
      dueOn: "2027-02-29",
    });
    expect(notADay.statusCode).toBe(422);
    expect(notADay.json().fields).toEqual({ dueOn: "not_a_day" });

    const notFuture = await sortHere(browser, id, {
      words: "A loose end",
      placeId,
      bringBackOn: "2026-12-14",
    });
    expect(notFuture.statusCode).toBe(422);
    expect(notFuture.json().fields).toEqual({ bringBackOn: "not_future" });

    const afterDue = await sortHere(browser, id, {
      words: "A loose end",
      placeId,
      dueOn: "2026-12-20",
      bringBackOn: "2026-12-24",
    });
    expect(afterDue.statusCode).toBe(422);
    expect(afterDue.json().fields).toEqual({ bringBackOn: "after_due" });

    expect(await rowOf(id)).toMatchObject({
      state: "unsorted",
      due_on: null,
      bring_back_on: null,
    });
  });

  test("an overdue task can still be put away", async () => {
    const browser = await newAccount("card-overdue@example.com");
    const id = await looseEnd(browser);
    const answer = await sortHere(browser, id, {
      words: "A loose end",
      placeId: browser.places[0],
      dueOn: "2026-12-01",
      bringBackOn: "2026-12-20",
    });
    expect(answer.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      due_on: "2026-12-01",
      bring_back_on: "2026-12-20",
    });
  });
});

describe("AC-005.6 and AC-005.7 changing dates on a task", () => {
  async function readyTask(browser: Browser, words = "A ready task"): Promise<string> {
    return insertTask(browser, {
      words,
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
    });
  }

  function editHere(browser: Browser, id: string, payload: Record<string, unknown>) {
    return server.inject({
      method: "PATCH",
      url: `/api/tasks/${id}`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), ...payload },
    });
  }

  test("Ready and Later accept both dates; With others and Done accept only a due date", async () => {
    const browser = await newAccount("edit-states@example.com");
    const ready = await readyTask(browser);
    const readyAnswer = await editHere(browser, ready, {
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
    });
    expect(readyAnswer.statusCode).toBe(200);
    expect(readyAnswer.json()).toMatchObject({
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
      droppedBringBackOn: null,
    });

    const later = await insertTask(browser, {
      words: "Later task",
      state: "later",
      place_id: browser.places[0] as string,
    });
    const laterAnswer = await editHere(browser, later, {
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-20",
    });
    expect(laterAnswer.statusCode).toBe(200);

    const withOthers = await insertTask(browser, {
      words: "With Sam",
      state: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-14",
    });
    const dueOnly = await editHere(browser, withOthers, { dueOn: "2027-01-20" });
    expect(dueOnly.statusCode).toBe(200);
    const refused = await editHere(browser, withOthers, { bringBackOn: "2026-12-20" });
    expect(refused.statusCode).toBe(422);
    expect(refused.json().fields).toEqual({ bringBackOn: "not_allowed" });

    const done = await insertTask(browser, {
      words: "Done task",
      state: "done",
      done_at: clock,
    });
    expect((await editHere(browser, done, { dueOn: "2027-01-20" })).statusCode).toBe(200);
    const doneRefused = await editHere(browser, done, { bringBackOn: "2026-12-20" });
    expect(doneRefused.statusCode).toBe(422);
    expect(doneRefused.json().fields).toEqual({ bringBackOn: "not_allowed" });
  });

  test("a loose end and Trash refuse both dates", async () => {
    const browser = await newAccount("edit-refuse@example.com");
    const loose = await insertTask(browser, { words: "Loose end", state: "unsorted" });
    const looseAnswer = await editHere(browser, loose, { dueOn: "2027-01-20" });
    expect(looseAnswer.statusCode).toBe(422);
    expect(looseAnswer.json().fields).toEqual({ dueOn: "not_allowed" });

    const trashed = await insertTask(browser, {
      words: "In Trash",
      state: "trashed",
      state_before_trash: "ready",
      trashed_at: clock,
    });
    const trashedAnswer = await editHere(browser, trashed, { bringBackOn: "2026-12-20" });
    expect(trashedAnswer.statusCode).toBe(422);
    expect(trashedAnswer.json().fields).toEqual({ bringBackOn: "not_allowed" });
  });

  test("a date can be set, changed and removed", async () => {
    const browser = await newAccount("edit-change@example.com");
    const id = await readyTask(browser);
    await editHere(browser, id, { dueOn: "2027-01-20", bringBackOn: "2026-12-20" });
    await editHere(browser, id, { dueOn: "2027-02-01" });
    expect(await rowOf(id)).toMatchObject({ due_on: "2027-02-01", bring_back_on: "2026-12-20" });
    await editHere(browser, id, { dueOn: null, bringBackOn: null });
    expect(await rowOf(id)).toMatchObject({ due_on: null, bring_back_on: null });
  });

  test("each refusal names the field, and nothing is saved", async () => {
    const browser = await newAccount("edit-refusals@example.com");
    const id = await readyTask(browser);

    const notADay = await editHere(browser, id, { dueOn: "2027-02-29" });
    expect(notADay.json().fields).toEqual({ dueOn: "not_a_day" });

    const notFuture = await editHere(browser, id, { bringBackOn: "2026-12-14" });
    expect(notFuture.json().fields).toEqual({ bringBackOn: "not_future" });

    const afterDue = await editHere(browser, id, {
      dueOn: "2026-12-20",
      bringBackOn: "2026-12-24",
    });
    expect(afterDue.json().fields).toEqual({ bringBackOn: "after_due" });

    expect(await rowOf(id)).toMatchObject({ due_on: null, bring_back_on: null });
  });

  test("a due date moved earlier takes the bring back day away and says so", async () => {
    const browser = await newAccount("edit-earlier@example.com");
    const id = await readyTask(browser);
    await editHere(browser, id, { dueOn: "2027-01-20", bringBackOn: "2027-01-10" });

    const answer = await editHere(browser, id, { dueOn: "2027-01-05" });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({
      dueOn: "2027-01-05",
      bringBackOn: null,
      droppedBringBackOn: "2027-01-10",
    });
    expect(await rowOf(id)).toMatchObject({ due_on: "2027-01-05", bring_back_on: null });
  });

  test("a due date changed on one device and words on another both survive", async () => {
    const browser = await newAccount("edit-devices@example.com");
    const id = await readyTask(browser);
    await editHere(browser, id, { dueOn: "2027-01-20" });
    await editHere(browser, id, { words: "Renamed elsewhere" });
    expect(await rowOf(id)).toMatchObject({
      words: "Renamed elsewhere",
      due_on: "2027-01-20",
    });
  });

  test("saving a task that became a loose end changes nothing", async () => {
    const browser = await newAccount("edit-came-back@example.com");
    const id = await insertTask(browser, {
      words: "Waiting to return",
      state: "later",
      bring_back_on: "2026-12-15",
    });

    clock = new Date("2026-12-15T09:00:00Z");
    await lists(browser);
    expect((await rowOf(id)).state).toBe("unsorted");

    const answer = await editHere(browser, id, {
      words: "Typed while open",
      openedAs: "later",
    });
    expect(answer.statusCode).toBe(409);
    expect(answer.json()).toEqual({ code: "came_back" });
    expect((await rowOf(id)).words).toBe("Waiting to return");
  });

  test("a Ready task whose day has come no longer shows its date", async () => {
    const browser = await newAccount("edit-spent@example.com");
    const id = await readyTask(browser);
    await editHere(browser, id, { bringBackOn: "2026-12-14" });

    const answer = await server.inject({
      method: "GET",
      url: `/api/tasks/${id}`,
      headers: headersOf(browser),
    });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({ bringBackOn: null });

    // A Later one always says its day, so it can still be changed.
    const project = await insertProject(browser, { name: "Garden jobs", state: "later" });
    const later = await insertTask(browser, {
      words: "Waiting on its project",
      state: "later",
      project_id: project,
      bring_back_on: "2026-12-14",
    });
    const laterAnswer = await server.inject({
      method: "GET",
      url: `/api/tasks/${later}`,
      headers: headersOf(browser),
    });
    expect(laterAnswer.json()).toMatchObject({ bringBackOn: "2026-12-14" });
  });
});

describe("AC-005.8 what a change of state does to the dates", () => {
  function moveHere(browser: Browser, id: string, payload: Record<string, unknown>) {
    return server.inject({
      method: "POST",
      url: `/api/tasks/${id}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), ...payload },
    });
  }

  test("above all, a Ready task with a date kept for later stays in Later with it", async () => {
    const browser = await newAccount("move-ready-later@example.com");
    const id = await insertTask(browser, {
      words: "Ready with a day",
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });

    const answer = await moveHere(browser, id, { to: "later" });
    expect(answer.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      state: "later",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
  });

  test("making it ready or handing it over drops a day still ahead, and says so", async () => {
    const browser = await newAccount("move-drops@example.com");
    const id = await insertTask(browser, {
      words: "Waiting",
      state: "later",
      place_id: browser.places[0] as string,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });

    const madeReady = await moveHere(browser, id, { to: "ready" });
    expect(madeReady.statusCode).toBe(200);
    expect(madeReady.json()).toMatchObject({ droppedBringBackOn: "2026-12-20" });
    expect(await rowOf(id)).toMatchObject({
      state: "ready",
      due_on: "2027-01-20",
      bring_back_on: null,
    });

    const other = await insertTask(browser, {
      words: "Handed over",
      state: "later",
      place_id: browser.places[0] as string,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
    const handed = await moveHere(browser, other, { to: "with_others", withWhom: "Sam" });
    expect(handed.statusCode).toBe(200);
    expect(handed.json()).toMatchObject({ droppedBringBackOn: "2026-12-20" });
    expect(await rowOf(other)).toMatchObject({
      state: "with_others",
      due_on: "2027-01-20",
      bring_back_on: null,
    });
  });

  test("a Later task with an old day loses it when it goes anywhere else", async () => {
    const browser = await newAccount("move-old-day@example.com");
    const id = await insertTask(browser, {
      words: "Old day",
      state: "done",
      done_at: clock,
      bring_back_on: "2026-12-14",
    });

    const answer = await moveHere(browser, id, { to: "later" });
    expect(answer.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({ state: "later", bring_back_on: null });
  });

  test("Done and Trash keep both dates", async () => {
    const browser = await newAccount("move-done@example.com");
    const doneId = await insertTask(browser, {
      words: "Done with dates",
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
    await moveHere(browser, doneId, { to: "done" });
    expect(await rowOf(doneId)).toMatchObject({
      state: "done",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });

    const trashedId = await insertTask(browser, {
      words: "Trashed with dates",
      state: "done",
      done_at: clock,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
    await moveHere(browser, trashedId, { to: "trashed" });
    expect(await rowOf(trashedId)).toMatchObject({
      state: "trashed",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
  });

  test("a tick and its Undo keep both dates", async () => {
    const browser = await newAccount("move-tick@example.com");
    const id = await insertTask(browser, {
      words: "Ticked",
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
    const tick = uuidv7();
    const done = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/done`,
      headers: headersOf(browser),
      payload: { changeId: tick },
    });
    expect(done.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      state: "done",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });

    const undo = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/undo-done`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: tick },
    });
    expect(undo.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      state: "ready",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
  });

  test("restoring from Trash brings both dates back, and says it is coming back", async () => {
    const browser = await newAccount("restore-ahead@example.com");
    const before = uuidv7();
    const id = await insertTask(browser, {
      words: "Trashed with a future day",
      state: "trashed",
      state_before_trash: "ready",
      trashed_at: clock,
      place_id: browser.places[0] as string,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
    await owner.updateTable("tasks").set({ last_change_id: before }).where("id", "=", id).execute();

    const answer = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/restore`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: before },
    });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({
      comingBackOn: "2026-12-20",
      returned: false,
    });
    expect(await rowOf(id)).toMatchObject({
      state: "ready",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
  });

  test("a restored Later task whose day has passed goes to Unsorted, and says so", async () => {
    const browser = await newAccount("restore-old@example.com");
    const before = uuidv7();
    const id = await insertTask(browser, {
      words: "Trashed past its day",
      state: "trashed",
      state_before_trash: "later",
      trashed_at: clock,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-14",
    });
    await owner.updateTable("tasks").set({ last_change_id: before }).where("id", "=", id).execute();

    const answer = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/restore`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: before },
    });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({
      comingBackOn: null,
      returned: true,
    });
    expect(await rowOf(id)).toMatchObject({
      state: "unsorted",
      due_on: null,
      bring_back_on: null,
    });
  });

  test("after a returned task is restored, a retry isn't called changed elsewhere", async () => {
    const browser = await newAccount("restore-retry@example.com");
    const before = uuidv7();
    const id = await insertTask(browser, {
      words: "Trashed past its day",
      state: "trashed",
      state_before_trash: "later",
      trashed_at: clock,
      bring_back_on: "2026-12-14",
    });
    await owner.updateTable("tasks").set({ last_change_id: before }).where("id", "=", id).execute();
    const changeId = uuidv7();
    await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/restore`,
      headers: headersOf(browser),
      payload: { changeId, undoes: before },
    });

    const again = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/restore`,
      headers: headersOf(browser),
      payload: { changeId, undoes: before },
    });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ ok: true });
  });
});

describe("AC-005.1, AC-005.3 and AC-005.5 dates in Ready and Coming back", () => {
  async function readyTask(
    browser: Browser,
    values: {
      words: string;
      due_on?: string | null;
      bring_back_on?: string | null;
      placeIndex?: number;
    },
  ): Promise<string> {
    return insertTask(browser, {
      words: values.words,
      state: "ready",
      place_id: browser.places[values.placeIndex ?? 0] as string,
      ready_since: clock,
      due_on: values.due_on ?? null,
      bring_back_on: values.bring_back_on ?? null,
    });
  }

  async function listOf(browser: Browser, state: string) {
    const answer = await server.inject({
      method: "GET",
      url: `/api/tasks?state=${state}`,
      headers: headersOf(browser),
    });
    expect(answer.statusCode).toBe(200);
    return answer.json() as { id: string; dueOn?: string | null; bringBackOn?: string | null }[];
  }

  test("a task waiting for a day is out of Ready and its counts, and comes back on the day", async () => {
    const browser = await newAccount("ready-hidden@example.com");
    const shown = await readyTask(browser, { words: "Shown" });
    const hidden = await readyTask(browser, {
      words: "Waiting",
      bring_back_on: "2026-12-15",
    });

    expect((await listOf(browser, "ready")).map((task) => task.id)).toEqual([shown]);
    const before = (
      await server.inject({
        method: "GET",
        url: "/api/tasks/counts",
        headers: headersOf(browser),
      })
    ).json();
    expect(before.comingBack).toBe(1);

    clock = new Date("2026-12-15T00:00:01Z");
    expect((await listOf(browser, "ready")).map((task) => task.id)).toEqual(
      expect.arrayContaining([shown, hidden]),
    );
    const after = (
      await server.inject({
        method: "GET",
        url: "/api/tasks/counts",
        headers: headersOf(browser),
      })
    ).json();
    expect(after.comingBack).toBe(0);
  });

  test("Ready is overdue, then today, then later by day, then none", async () => {
    const browser = await newAccount("ready-order@example.com");
    const none = await readyTask(browser, { words: "None" });
    const later = await readyTask(browser, { words: "Later", due_on: "2026-12-21" });
    const today = await readyTask(browser, { words: "Today", due_on: "2026-12-14" });
    const overdue = await readyTask(browser, { words: "Overdue", due_on: "2026-12-04" });

    expect((await listOf(browser, "ready")).map((task) => task.id)).toEqual([
      overdue,
      today,
      later,
      none,
    ]);
  });

  test("Coming back is soonest first, then due with none last, and leaves out Later projects", async () => {
    const browser = await newAccount("coming-back-order@example.com");
    const laterProject = await insertProject(browser, { name: "Garden jobs", state: "later" });
    const hidden = await insertTask(browser, {
      words: "Hidden with its project",
      state: "later",
      project_id: laterProject,
      bring_back_on: "2026-12-15",
    });

    const soonNoDue = await readyTask(browser, {
      words: "Soon, no due",
      bring_back_on: "2026-12-16",
    });
    const soonDue = await readyTask(browser, {
      words: "Soon, due",
      due_on: "2027-01-20",
      bring_back_on: "2026-12-16",
    });
    const laterLate = await insertTask(browser, {
      words: "Later, late day",
      state: "later",
      bring_back_on: "2026-12-25",
    });

    const list = await listOf(browser, "coming_back");
    expect(list.map((task) => task.id)).toEqual([soonDue, soonNoDue, laterLate]);
    expect(list.map((task) => task.id)).not.toContain(hidden);
    expect(list[0]).toMatchObject({
      state: "ready",
      dueOn: "2027-01-20",
      bringBackOn: "2026-12-16",
    });
    const laterList = (await listOf(browser, "later")) as unknown as { id: string; kind: string }[];
    expect(laterList.filter((item) => item.kind === "task").map((item) => item.id)).toEqual([
      laterLate,
    ]);
  });

  test("the counts use the same rows as the lists", async () => {
    const browser = await newAccount("counts-match@example.com");
    await readyTask(browser, { words: "Waiting", bring_back_on: "2026-12-16" });
    await insertTask(browser, {
      words: "Kept",
      state: "later",
      bring_back_on: "2026-12-20",
    });
    await insertTask(browser, { words: "Another kept", state: "later" });

    const counts = (
      await server.inject({
        method: "GET",
        url: "/api/tasks/counts",
        headers: headersOf(browser),
      })
    ).json();
    expect(counts.comingBack).toBe(2);
    expect(counts.later).toBe(2);
    expect(counts.withOthers).toBe(0);
    expect(counts.done).toBe(0);
    expect(counts.trashed).toBe(0);
  });
});

describe("AC-005.9 and AC-005.10 projects and their dates", () => {
  async function projects(browser: Browser) {
    const answer = await server.inject({
      method: "GET",
      url: "/api/projects",
      headers: headersOf(browser),
    });
    expect(answer.statusCode).toBe(200);
    return answer.json() as {
      id: string;
      ready: number;
      withOthers: number;
      comingBack: number;
    }[];
  }

  async function projectPage(browser: Browser, id: string) {
    const answer = await server.inject({
      method: "GET",
      url: `/api/projects/${id}`,
      headers: headersOf(browser),
    });
    expect(answer.statusCode).toBe(200);
    return answer.json() as {
      tasks: {
        id: string;
        state: string;
        group: string;
        dueOn: string | null;
        bringBackOn: string | null;
      }[];
    };
  }

  test("a project whose only task waits for a day says so, and isn't stuck", async () => {
    const browser = await newAccount("project-waiting@example.com");
    const waiting = await insertProject(browser, { name: "Aardvark", state: "active" });
    await insertTask(browser, {
      words: "Waiting in the project",
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
      project_id: waiting,
      bring_back_on: "2026-12-16",
    });
    const stuck = await insertProject(browser, { name: "Zebra", state: "active" });

    const list = await projects(browser);
    expect(list.find((project) => project.id === waiting)).toMatchObject({
      ready: 0,
      withOthers: 0,
      comingBack: 1,
    });
    // A stuck project sorts first: the one waiting for a day is not stuck.
    expect(list.map((project) => project.id)).toEqual([stuck, waiting]);
  });

  test("the project page groups its tasks, and each shows once", async () => {
    const browser = await newAccount("project-groups@example.com");
    const project = await insertProject(browser, { name: "Garden fence", state: "active" });
    const withOthers = await insertTask(browser, {
      words: "With Sam",
      state: "with_others",
      with_whom: "Sam",
      handed_over_on: "2026-12-14",
      project_id: project,
    });
    const waitingLate = await insertTask(browser, {
      words: "Waiting, later day",
      state: "later",
      project_id: project,
      due_on: "2027-01-20",
      bring_back_on: "2026-12-20",
    });
    const waitingSoon = await insertTask(browser, {
      words: "Waiting, sooner",
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
      project_id: project,
      bring_back_on: "2026-12-16",
    });
    const done = await insertTask(browser, {
      words: "Done",
      state: "done",
      done_at: clock,
      project_id: project,
    });

    const page = await projectPage(browser, project);
    expect(page.tasks.map((task) => task.id)).toEqual([withOthers, waitingSoon, waitingLate, done]);
    expect(page.tasks.map((task) => task.group)).toEqual([
      "with_others",
      "coming_back",
      "coming_back",
      "done",
    ]);
  });

  test("a task in a Later project whose day has come stays in Later", async () => {
    const browser = await newAccount("project-later-group@example.com");
    const project = await insertProject(browser, { name: "Garden fence", state: "later" });
    const old = await insertTask(browser, {
      words: "Later, its day came",
      state: "later",
      project_id: project,
      bring_back_on: "2026-12-14",
    });

    const page = await projectPage(browser, project);
    expect(page.tasks.map((task) => task.id)).toEqual([old]);
    expect(page.tasks[0]).toMatchObject({ group: "later", bringBackOn: "2026-12-14" });
  });

  test("making a Later project active returns its waiting Later tasks, and says how many", async () => {
    const browser = await newAccount("project-active@example.com");
    const project = await insertProject(browser, { name: "Garden fence", state: "later" });
    const laterTask = await insertTask(browser, {
      words: "Loose end again",
      state: "later",
      project_id: project,
      bring_back_on: "2026-12-14",
    });
    const readyTask = await insertTask(browser, {
      words: "Ready now",
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
      project_id: project,
      bring_back_on: "2026-12-14",
    });

    // Nothing shows anywhere while the project is in Later.
    expect((await listOfIds(browser, "ready")).length).toBe(0);
    expect((await listOfIds(browser, "coming_back")).length).toBe(0);

    const answer = await server.inject({
      method: "POST",
      url: `/api/projects/${project}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), from: "later", to: "active" },
    });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({ returned: 1 });
    expect(await rowOf(laterTask)).toMatchObject({
      state: "unsorted",
      project_id: null,
      bring_back_on: null,
    });
    expect(await rowOf(readyTask)).toMatchObject({ state: "ready" });
    expect(await listOfIds(browser, "ready")).toEqual([readyTask]);
  });

  test("restoring an active project returns its waiting Later tasks, and says how many", async () => {
    const browser = await newAccount("project-restore@example.com");
    const project = await insertProject(browser, { name: "Garden fence", state: "trashed" });
    await owner
      .updateTable("projects")
      .set({ state_before_trash: "active" })
      .where("id", "=", project)
      .execute();
    const waiting = await insertTask(browser, {
      words: "Deleted with its project",
      state: "trashed",
      project_id: project,
      bring_back_on: "2026-12-14",
      state_before_trash: "later",
      trashed_at: clock,
      trashed_with_project: true,
    });

    const answer = await server.inject({
      method: "POST",
      url: `/api/projects/${project}/restore`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7() },
    });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({ returned: 1 });
    expect(await rowOf(waiting)).toMatchObject({ state: "unsorted", bring_back_on: null });
  });

  test("finishing a project counts a task waiting for a day among the rest", async () => {
    const browser = await newAccount("project-finish@example.com");
    const project = await insertProject(browser, { name: "Garden fence", state: "active" });
    await insertTask(browser, {
      words: "Waiting",
      state: "later",
      project_id: project,
      bring_back_on: "2026-12-20",
    });

    const answer = await server.inject({
      method: "POST",
      url: `/api/projects/${project}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), from: "active", to: "finished" },
    });
    expect(answer.statusCode).toBe(409);
    expect(answer.json()).toEqual({ code: "choose", counts: { tasks: 1, done: 0 } });
  });

  test("a task that returns to Unsorted can leave its project stuck", async () => {
    const browser = await newAccount("project-stuck@example.com");
    const project = await insertProject(browser, { name: "Garden fence", state: "active" });
    await insertTask(browser, {
      words: "Waiting",
      state: "later",
      project_id: project,
      bring_back_on: "2026-12-14",
    });

    clock = new Date("2026-12-15T09:00:00Z");
    await lists(browser);
    const list = await projects(browser);
    expect(list.find((row) => row.id === project)).toMatchObject({
      ready: 0,
      withOthers: 0,
      comingBack: 0,
    });
  });
});

async function listOfIds(browser: Browser, state: string): Promise<string[]> {
  const answer = await server.inject({
    method: "GET",
    url: `/api/tasks?state=${state}`,
    headers: headersOf(browser),
  });
  expect(answer.statusCode).toBe(200);
  return (answer.json() as { id: string }[]).map((task) => task.id);
}

describe("AC-005.12 a move says the task came back while its page was open", () => {
  test("moving a task that became a loose end saves nothing", async () => {
    const browser = await newAccount("move-came-back@example.com");
    const id = await insertTask(browser, {
      words: "Waiting on its page",
      state: "later",
      place_id: browser.places[0] as string,
      bring_back_on: "2026-12-15",
    });

    clock = new Date("2026-12-15T09:00:00Z");
    await lists(browser);
    expect((await rowOf(id)).state).toBe("unsorted");

    const answer = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/move`,
      headers: headersOf(browser),
      payload: {
        changeId: uuidv7(),
        to: "ready",
        placeId: browser.places[0],
        openedAs: "later",
      },
    });
    expect(answer.statusCode).toBe(409);
    expect(answer.json()).toEqual({ code: "came_back" });
    expect(await rowOf(id)).toMatchObject({ state: "unsorted", words: "Waiting on its page" });
  });
});

describe("AC-005.3 an undo of a tick says nothing about a spent day", () => {
  test("a Ready task whose day has come answers no bring back day", async () => {
    const browser = await newAccount("undo-spent@example.com");
    const id = await insertTask(browser, {
      words: "Ticked after its day",
      state: "ready",
      place_id: browser.places[0] as string,
      ready_since: clock,
      bring_back_on: "2026-12-14",
    });

    const tick = uuidv7();
    const done = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/done`,
      headers: headersOf(browser),
      payload: { changeId: tick },
    });
    expect(done.statusCode).toBe(200);

    const undo = await server.inject({
      method: "POST",
      url: `/api/tasks/${id}/undo-done`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: tick },
    });
    expect(undo.statusCode).toBe(200);
    expect(undo.json()).toMatchObject({ bringBackOn: null });
  });
});
