import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { changeResetDay } from "../../src/server/features/resets/index.ts";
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

function viewHere(browser: Browser) {
  return server.inject({ method: "GET", url: "/api/resets", headers: headersOf(browser) });
}

function startHere(browser: Browser, id = uuidv7()) {
  return server.inject({
    method: "POST",
    url: "/api/resets",
    headers: headersOf(browser),
    payload: { id },
  });
}

function stepHere(browser: Browser, id: string, step: number, result: "clear" | "skipped") {
  return server.inject({
    method: "POST",
    url: `/api/resets/${id}/steps/${step}`,
    headers: headersOf(browser),
    payload: { result },
  });
}

function answerHere(browser: Browser, id: string, step: number, itemId: string) {
  return server.inject({
    method: "POST",
    url: `/api/resets/${id}/answers`,
    headers: headersOf(browser),
    payload: { step, itemId },
  });
}

function redoHere(browser: Browser, id: string) {
  return server.inject({
    method: "POST",
    url: `/api/resets/${id}/redo`,
    headers: headersOf(browser),
  });
}

function endHere(browser: Browser, id: string) {
  return server.inject({
    method: "POST",
    url: `/api/resets/${id}/end`,
    headers: headersOf(browser),
  });
}

async function insertStoredTask(
  browser: Browser,
  over: {
    state: "with_others" | "later";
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
      words: "A reset row",
      note: "",
      state: over.state,
      place_id: null,
      ready_since: null,
      done_at: null,
      last_change_id: uuidv7(),
      words_before_sort: null,
      note_before_sort: null,
      with_whom: over.state === "with_others" ? "Sam" : null,
      handed_over_on: over.state === "with_others" ? (over.handedOverOn ?? "2026-12-01") : null,
      state_before_trash: null,
      trashed_at: null,
      project_id: null,
      trashed_with_project: false,
      due_on: null,
      bring_back_on: null,
      last_looked_at: over.lastLookedAt ?? null,
      created_at: created,
      updated_at: created,
    })
    .execute();
  return id;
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

async function sortHere(browser: Browser, id: string, dueOn?: string): Promise<void> {
  const response = await server.inject({
    method: "POST",
    url: `/api/tasks/${id}/sort`,
    headers: headersOf(browser),
    payload: {
      changeId: uuidv7(),
      words: "A ready task",
      placeId: browser.places[0],
      ...(dueOn ? { dueOn } : {}),
    },
  });
  expect(response.statusCode).toBe(200);
}

async function resetsInDatabase(accountId: string) {
  return real
    .as("owner")
    .selectFrom("resets")
    .selectAll()
    .where("account_id", "=", accountId)
    .orderBy("started_at")
    .execute();
}

describe("AC-006.1 starting, stopping and carrying on", () => {
  test("five presses at the same moment start one reset", async () => {
    clock = new Date("2026-12-13T09:00:00Z");
    const browser = await newAccount("five-starts@example.com");
    await catchHere(browser, "A loose end");
    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => startHere(browser)));

    for (const answer of answers) expect([200, 201]).toContain(answer.statusCode);
    const ids = new Set(
      answers.map((answer) => answer.json().reset?.id ?? answer.json().ended?.id),
    );
    expect(ids.size).toBe(1);

    const rows = await resetsInDatabase(browser.accountId);
    expect(rows).toHaveLength(1);
    expect(answers.filter((answer) => answer.statusCode === 201)).toHaveLength(1);
  });

  test("a reset can be carried on for 7 days to the second", async () => {
    const browser = await newAccount("seven-days@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    await catchHere(browser, "A loose end");
    const started = await startHere(browser);
    expect(started.statusCode).toBe(201);
    const id = started.json().reset.id as string;

    clock = new Date("2026-12-20T08:59:59.999Z");
    expect((await viewHere(browser)).json().reset.id).toBe(id);

    clock = new Date("2026-12-20T09:00:00.000Z");
    expect((await viewHere(browser)).json().reset).toBeNull();
    const tooLate = await stepHere(browser, id, 1, "skipped");
    expect(tooLate.statusCode).toBe(409);
    expect(tooLate.json()).toEqual({ code: "ran_out" });
    clock = new Date("2026-12-13T09:00:00Z");
  });

  test("opening the screen starts nothing, and reading changes nothing", async () => {
    const browser = await newAccount("reading@example.com");
    await catchHere(browser, "A loose end");

    const first = await viewHere(browser);
    expect(first.statusCode).toBe(200);
    expect(first.json().reset).toBeNull();
    expect(await resetsInDatabase(browser.accountId)).toEqual([]);

    await startHere(browser);
    const [before] = await resetsInDatabase(browser.accountId);
    await viewHere(browser);
    await viewHere(browser);
    const [after] = await resetsInDatabase(browser.accountId);
    expect(after).toEqual(before);
  });

  test("a reset with nothing to do clears itself and counts", async () => {
    const browser = await newAccount("nothing-to-do@example.com");
    const answer = await startHere(browser);
    expect(answer.statusCode).toBe(201);
    const view = answer.json();
    expect(view.reset).toBeNull();
    expect(view.ended.weekStartsOn).toBe("2026-12-13");
    expect(view.week.counted).toBe(true);

    const [row] = await resetsInDatabase(browser.accountId);
    expect(row?.finished_at).not.toBeNull();
    expect(row?.results).toEqual(["nothing", "nothing", "nothing", "nothing", "nothing"]);
  });
});

describe("AC-006.2 and AC-006.8 moving through the steps", () => {
  test("a step with work left refuses to clear", async () => {
    const browser = await newAccount("not-clear@example.com");
    await catchHere(browser, "A loose end");
    const id = (await startHere(browser)).json().reset.id as string;

    const refused = await stepHere(browser, id, 1, "clear");
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({ code: "not_clear" });
    expect((await resetsInDatabase(browser.accountId))[0]?.results[0]).toBe("to_do");
  });

  test("clearing the last loose end finishes a reset with nothing else to do", async () => {
    const browser = await newAccount("clear-step-one@example.com");
    const loose = await catchHere(browser, "A loose end");
    const id = (await startHere(browser)).json().reset.id as string;
    await sortHere(browser, loose);

    const answer = await stepHere(browser, id, 1, "clear");
    expect(answer.statusCode).toBe(200);
    const { view, movedOn } = answer.json();
    expect(movedOn).toBe(false);
    expect(view.reset).toBeNull();
    expect(view.ended.id).toBe(id);
    expect(view.ended.weekStartsOn).toBe("2026-12-13");

    const [row] = await resetsInDatabase(browser.accountId);
    expect(row?.results).toEqual(["clear", "nothing", "nothing", "nothing", "nothing"]);
    expect(row?.week_starts_on).toBe("2026-12-13");
  });

  test("a clear sent twice is answered from the saved result", async () => {
    const browser = await newAccount("sent-twice@example.com");
    const loose = await catchHere(browser, "A loose end");
    const id = (await startHere(browser)).json().reset.id as string;
    await sortHere(browser, loose, "2026-12-13");

    expect((await stepHere(browser, id, 1, "clear")).statusCode).toBe(200);
    const again = await stepHere(browser, id, 1, "clear");
    expect(again.statusCode).toBe(200);
    expect(again.json().movedOn).toBe(false);
    expect(again.json().view.reset.at).toBe(2);
    expect((await resetsInDatabase(browser.accountId))[0]?.results[0]).toBe("clear");
  });

  test("a step that moved on elsewhere changes nothing and says so", async () => {
    const browser = await newAccount("two-devices@example.com");
    const loose = await catchHere(browser, "A loose end");
    const id = (await startHere(browser)).json().reset.id as string;
    await sortHere(browser, loose, "2026-12-13");

    const skipped = await stepHere(browser, id, 1, "skipped");
    expect(skipped.json().view.reset.at).toBe(2);

    const late = await stepHere(browser, id, 1, "clear");
    expect(late.statusCode).toBe(200);
    expect(late.json().movedOn).toBe(true);
    expect(late.json().view.reset.at).toBe(2);
    expect((await resetsInDatabase(browser.accountId))[0]?.results[0]).toBe("skipped");
  });

  test("a cleared step stays cleared when a loose end arrives afterwards", async () => {
    const browser = await newAccount("stays-clear@example.com");
    const loose = await catchHere(browser, "A loose end");
    const id = (await startHere(browser)).json().reset.id as string;
    await sortHere(browser, loose, "2026-12-13");
    await stepHere(browser, id, 1, "clear");

    await catchHere(browser, "A new loose end");
    const view = (await viewHere(browser)).json();
    console.log("DEBUG", await resetsInDatabase(browser.accountId), JSON.stringify(view));
    expect(view.reset.at).toBe(2);
    expect(view.reset.results[0]).toBe("clear");
    expect(view.now.looseEnds).toBe(1);
  });

  test("an ended reset can't be moved on, but a step sent twice still answers", async () => {
    const browser = await newAccount("ended@example.com");
    const loose = await catchHere(browser, "A loose end");
    const id = (await startHere(browser)).json().reset.id as string;
    await sortHere(browser, loose);
    await stepHere(browser, id, 1, "clear");

    const ended = await stepHere(browser, id, 2, "skipped");
    expect(ended.statusCode).toBe(409);
    expect(ended.json()).toEqual({ code: "ended" });

    const twice = await stepHere(browser, id, 1, "clear");
    expect(twice.statusCode).toBe(200);
    expect(twice.json().view.ended.id).toBe(id);
  });
});

describe("AC-006.14 days, weeks and midnight", () => {
  test("a reset finished just after midnight counts for the new week in three zones", async () => {
    for (const [timeZone, moment] of [
      ["America/New_York", "2026-12-13T05:00:00Z"],
      ["Europe/London", "2026-12-13T00:00:00Z"],
      ["Africa/Cairo", "2026-12-12T22:00:00Z"],
    ] as const) {
      clock = new Date(moment);
      const browser = await newAccount(
        `midnight-${timeZone.replace("/", "-")}@example.com`,
        timeZone,
      );
      const view = (await startHere(browser)).json();
      expect(view.ended.weekStartsOn, timeZone).toBe("2026-12-13");
    }
  });

  test("a reset finished just before midnight counts for the week that is ending", async () => {
    for (const [timeZone, moment] of [
      ["America/New_York", "2026-12-13T04:59:59Z"],
      ["Europe/London", "2026-12-12T23:59:59Z"],
      ["Africa/Cairo", "2026-12-12T21:59:59Z"],
    ] as const) {
      clock = new Date(moment);
      const browser = await newAccount(
        `before-${timeZone.replace("/", "-")}@example.com`,
        timeZone,
      );
      const view = (await startHere(browser)).json();
      expect(view.ended.weekStartsOn, timeZone).toBe("2026-12-06");
    }
  });

  test("a week counts once, and finishing again says it was already counted", async () => {
    clock = new Date("2026-12-13T09:00:00Z");
    const browser = await newAccount("counted-once@example.com");
    const first = (await startHere(browser)).json();
    expect(first.ended.alreadyCounted).toBe(false);

    const again = await startHere(browser);
    expect(again.statusCode).toBe(201);
    expect(again.json().ended.weekStartsOn).toBe("2026-12-13");
    expect(again.json().ended.alreadyCounted).toBe(true);
    expect(again.json().week.counted).toBe(true);
  });
});

describe("AC-006.6 and AC-006.7 answers", () => {
  test("still waiting is saved for this reset and asked again in the next one", async () => {
    const browser = await newAccount("still-waiting@example.com");
    const taskId = await insertStoredTask(browser, {
      state: "with_others",
      handedOverOn: "2026-12-01",
    });
    const first = (await startHere(browser)).json();
    expect(first.reset.at).toBe(4);
    expect(first.reset.items.map((item: { id: string }) => item.id)).toEqual([taskId]);

    const answered = await answerHere(browser, first.reset.id, 4, taskId);
    expect(answered.statusCode).toBe(200);
    expect(answered.json().reset).toBeNull();

    const again = (await startHere(browser)).json();
    expect(again.reset.at).toBe(4);
    expect(again.reset.id).not.toBe(first.reset.id);
    expect(again.reset.items.map((item: { id: string }) => item.id)).toEqual([taskId]);
  });

  test("keeping one puts it behind the ones not looked at yet", async () => {
    const browser = await newAccount("keep-back@example.com");
    const tasks = [];
    for (let day = 1; day <= 12; day += 1) {
      tasks.push(
        await insertStoredTask(browser, {
          state: "later",
          createdAt: new Date(`2026-12-${String(day).padStart(2, "0")}T09:00:00Z`),
        }),
      );
    }
    const first = (await startHere(browser)).json();
    expect(first.reset.at).toBe(5);
    expect(first.reset.items).toHaveLength(10);
    const chosen = first.reset.items.map((item: { id: string }) => item.id);
    expect(chosen).toEqual(tasks.slice(0, 10));

    let view = first;
    for (let index = 0; index < 10; index += 1) {
      const answer = await answerHere(browser, view.reset.id, 5, view.reset.items[0].id);
      expect(answer.statusCode).toBe(200);
      view = answer.json();
    }
    expect(view.reset).toBeNull();

    const second = (await startHere(browser)).json();
    expect(second.reset.at).toBe(5);
    expect(second.reset.items.slice(0, 2).map((item: { id: string }) => item.id)).toEqual(
      tasks.slice(10),
    );
  });

  test("a change on another screen answers the item here", async () => {
    const browser = await newAccount("answered-elsewhere@example.com");
    const taskId = await insertStoredTask(browser, {
      state: "with_others",
      handedOverOn: "2026-12-01",
    });
    const view = (await startHere(browser)).json();
    expect(view.reset.at).toBe(4);

    const done = await server.inject({
      method: "POST",
      url: `/api/tasks/${taskId}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), to: "done" },
    });
    expect(done.statusCode).toBe(200);

    const after = (await viewHere(browser)).json();
    expect(after.reset.at).toBe(4);
    expect(after.reset.items).toEqual([]);
    expect(after.reset.left).toBe(0);

    const answer = await answerHere(browser, view.reset.id, 4, taskId);
    expect(answer.statusCode).toBe(200);
    expect(answer.json().reset).toBeNull();
  });

  test("the chosen items stay chosen after a stop, and something new waits for the next reset", async () => {
    const browser = await newAccount("fixed-items@example.com");
    const tasks = [];
    for (let day = 1; day <= 12; day += 1) {
      tasks.push(
        await insertStoredTask(browser, {
          state: "later",
          createdAt: new Date(`2026-12-${String(day).padStart(2, "0")}T09:00:00Z`),
        }),
      );
    }
    const first = (await startHere(browser)).json();
    const chosen = first.reset.items.map((item: { id: string }) => item.id);

    const added = await insertStoredTask(browser, {
      state: "later",
      createdAt: new Date("2026-12-12T10:00:00Z"),
    });
    const reopened = (await viewHere(browser)).json();
    expect(reopened.reset.items.map((item: { id: string }) => item.id)).toEqual(chosen);
    expect(chosen).not.toContain(added);

    await answerHere(browser, first.reset.id, 5, chosen[0]);
    const after = (await viewHere(browser)).json();
    expect(after.reset.items.map((item: { id: string }) => item.id)).toEqual(chosen.slice(1));
  });
});

describe("AC-006.8 redo and end", () => {
  test("doing the skipped steps again keeps the answers and then counts", async () => {
    const browser = await newAccount("redo@example.com");
    const loose = await catchHere(browser, "A dated task");
    await sortHere(browser, loose, "2026-12-13");
    const view = (await startHere(browser)).json();
    expect(view.reset.at).toBe(2);
    expect(view.reset.results[0]).toBe("nothing");

    await stepHere(browser, view.reset.id, 2, "skipped");
    const skipped = (await viewHere(browser)).json();
    expect(skipped.reset.at).toBe("skipped");

    const redone = await redoHere(browser, view.reset.id);
    expect(redone.statusCode).toBe(200);
    expect(redone.json().reset.at).toBe(2);
    expect(redone.json().reset.results[0]).toBe("nothing");
    expect(redone.json().reset.results[1]).toBe("to_do");

    const cleared = await stepHere(browser, view.reset.id, 2, "clear");
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json().view.reset).toBeNull();
    expect(cleared.json().view.ended.weekStartsOn).toBe("2026-12-13");
    expect(cleared.json().view.week.counted).toBe(true);
  });

  test("ending without counting names no week, and can't be sent while a step is left", async () => {
    const browser = await newAccount("end@example.com");
    const loose = await catchHere(browser, "A dated task");
    await sortHere(browser, loose, "2026-12-13");
    const view = (await startHere(browser)).json();

    const tooEarly = await endHere(browser, view.reset.id);
    expect(tooEarly.statusCode).toBe(409);
    expect(tooEarly.json()).toEqual({ code: "not_clear" });

    await stepHere(browser, view.reset.id, 2, "skipped");
    const ended = await endHere(browser, view.reset.id);
    expect(ended.statusCode).toBe(200);
    expect(ended.json().reset).toBeNull();
    expect(ended.json().ended.weekStartsOn).toBeNull();
    expect(ended.json().ended.alreadyCounted).toBe(false);
    expect(ended.json().week.counted).toBe(false);

    const again = await endHere(browser, view.reset.id);
    expect(again.statusCode).toBe(200);
    expect(again.json().ended.id).toBe(view.reset.id);
  });
});

describe("AC-006.15 another account's reset answers nothing", () => {
  test("every route gives the same not found as for a reset that doesn't exist", async () => {
    const mine = await newAccount("reset-mine@example.com");
    const theirs = await newAccount("reset-theirs@example.com");
    await catchHere(mine, "A loose end");
    const id = (await startHere(mine)).json().reset.id as string;
    const itemId = uuidv7();

    for (const answer of [
      await server.inject({
        method: "POST",
        url: `/api/resets/${id}/steps/1`,
        headers: headersOf(theirs),
        payload: { result: "skipped" },
      }),
      await answerHere(theirs, id, 4, itemId),
      await redoHere(theirs, id),
      await endHere(theirs, id),
    ]) {
      expect(answer.statusCode).toBe(404);
      expect(answer.json()).toEqual({ code: "not_found" });
    }

    const mineView = (await viewHere(mine)).json();
    expect(mineView.reset.results[0]).toBe("to_do");
  });

  test("starting one with an ID someone else has used says not found, and starts nothing", async () => {
    const mine = await newAccount("start-mine@example.com");
    const theirs = await newAccount("start-theirs@example.com");
    await catchHere(mine, "A loose end");
    await catchHere(theirs, "Their loose end");
    const id = (await startHere(mine)).json().reset.id as string;

    const answer = await server.inject({
      method: "POST",
      url: "/api/resets",
      headers: headersOf(theirs),
      payload: { id },
    });
    expect(answer.statusCode).toBe(404);
    expect(answer.json()).toEqual({ code: "not_found" });
    expect((await viewHere(theirs)).json().reset).toBeNull();
    expect((await viewHere(mine)).json().reset.id).toBe(id);
  });
});

function summaryHere(browser: Browser) {
  return server.inject({ method: "GET", url: "/api/resets/summary", headers: headersOf(browser) });
}

function dismissHere(browser: Browser) {
  return server.inject({
    method: "POST",
    url: "/api/resets/dismiss",
    headers: headersOf(browser),
  });
}

describe("AC-006.9 the reminder line", () => {
  test("it first shows on the first reset day after signing up, and follows the reset's state", async () => {
    clock = new Date("2026-12-09T09:00:00Z");
    const browser = await newAccount("line-states@example.com");
    await catchHere(browser, "A loose end");

    clock = new Date("2026-12-12T09:00:00Z");
    expect((await summaryHere(browser)).json().line).toBeNull();

    clock = new Date("2026-12-13T09:00:00Z");
    expect((await summaryHere(browser)).json().line).toBe("due");

    await startHere(browser);
    expect((await summaryHere(browser)).json().line).toBe("carry_on");

    const loose = await real
      .as("owner")
      .selectFrom("tasks")
      .select("id")
      .where("account_id", "=", browser.accountId)
      .executeTakeFirstOrThrow();
    await sortHere(browser, loose.id);
    const reset = (await viewHere(browser)).json().reset;
    await stepHere(browser, reset.id, 1, "clear");
    expect((await summaryHere(browser)).json().line).toBeNull();
    expect((await summaryHere(browser)).json().finished).toEqual({ weeks: 1, of: 1 });
  });

  test("dismissing hides it on every device until the next reset day", async () => {
    clock = new Date("2026-12-12T09:00:00Z");
    const browser = await newAccount("dismissed@example.com");
    clock = new Date("2026-12-13T09:00:00Z");
    expect((await summaryHere(browser)).json().line).toBe("due");

    const dismissed = await dismissHere(browser);
    expect(dismissed.statusCode).toBe(200);
    expect(dismissed.json().line).toBeNull();
    expect((await summaryHere(browser)).json().line).toBeNull();

    clock = new Date("2026-12-19T09:00:00Z");
    expect((await summaryHere(browser)).json().line).toBeNull();

    clock = new Date("2026-12-20T09:00:00Z");
    expect((await summaryHere(browser)).json().line).toBe("due");
  });
});

describe("AC-006.10 the success measure", () => {
  test("counts from the first week, this week included", async () => {
    clock = new Date("2026-12-13T09:00:00Z");
    const browser = await newAccount("measure@example.com");
    expect((await summaryHere(browser)).json().finished).toBeNull();

    await real
      .as("owner")
      .insertInto("reset_settings")
      .values({
        account_id: browser.accountId,
        first_week_starts_on: "2026-11-29",
        dismissed_week_starts_on: null,
      })
      .execute();
    for (const week of ["2026-11-29", "2026-12-13"]) {
      await real
        .as("owner")
        .insertInto("resets")
        .values({
          id: uuidv7(),
          account_id: browser.accountId,
          started_at: new Date("2026-12-13T08:00:00Z"),
          results: ["clear", "clear", "clear", "clear", "clear"],
          finished_at: new Date("2026-12-13T08:30:00Z"),
          week_starts_on: week,
        })
        .execute();
    }

    expect((await summaryHere(browser)).json().finished).toEqual({ weeks: 2, of: 3 });
  });

  test("deleting the first task for good doesn't move the first week", async () => {
    clock = new Date("2026-11-29T09:00:00Z");
    const browser = await newAccount("purged-first@example.com");
    const loose = await catchHere(browser, "The very first loose end");
    await sortHere(browser, loose);
    await real.as("owner").deleteFrom("tasks").where("id", "=", loose).execute();

    clock = new Date("2026-12-13T09:00:00Z");
    expect((await summaryHere(browser)).json().finished).toEqual({ weeks: 0, of: 3 });
    const settings = await real
      .as("owner")
      .selectFrom("reset_settings")
      .select("first_week_starts_on")
      .where("account_id", "=", browser.accountId)
      .executeTakeFirstOrThrow();
    expect(settings.first_week_starts_on).toBe("2026-11-29");
  });
});

describe("AC-006.7 and AC-006.13 fixed items stay fixed", () => {
  test("a restored Later task with an older caught moment does not push a fixed item out", async () => {
    clock = new Date("2026-12-13T09:00:00Z");
    const browser = await newAccount("restored-item@example.com");
    const owner = real.as("owner");
    const created = Array.from({ length: 10 }, () => uuidv7());
    await owner
      .insertInto("tasks")
      .values(
        created.map((id, index) => {
          const created = new Date(`2026-12-01T09:${String(index).padStart(2, "0")}:00Z`);
          return {
            id,
            account_id: browser.accountId,
            words: `A later row ${index + 1}`,
            note: "",
            state: "later" as const,
            place_id: null,
            ready_since: null,
            done_at: null,
            last_change_id: uuidv7(),
            words_before_sort: null,
            note_before_sort: null,
            with_whom: null,
            handed_over_on: null,
            state_before_trash: null,
            trashed_at: null,
            project_id: null,
            trashed_with_project: false,
            due_on: null,
            bring_back_on: null,
            last_looked_at: null,
            created_at: created,
            updated_at: created,
          };
        }),
      )
      .execute();
    const started = await startHere(browser);
    expect(started.json().reset.at).toBe(5);
    const before = (started.json().reset.items as { id: string }[]).map((item) => item.id);
    expect(before).toHaveLength(10);

    // A Later task trashed before the reset comes back with an older caught moment, so it would
    // rank first in a fresh top 10. The list fixed when the step opened must stay the same.
    const undoId = uuidv7();
    const restoredId = uuidv7();
    const old = new Date("2026-11-01T09:00:00Z");
    await owner
      .insertInto("tasks")
      .values({
        id: restoredId,
        account_id: browser.accountId,
        words: "Restored later task",
        note: "",
        state: "trashed",
        place_id: null,
        ready_since: null,
        done_at: null,
        last_change_id: undoId,
        words_before_sort: null,
        note_before_sort: null,
        with_whom: null,
        handed_over_on: null,
        state_before_trash: "later",
        trashed_at: clock,
        project_id: null,
        trashed_with_project: false,
        due_on: null,
        bring_back_on: null,
        last_looked_at: null,
        created_at: old,
        updated_at: old,
      })
      .execute();
    const restored = await server.inject({
      method: "POST",
      url: `/api/tasks/${restoredId}/restore`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), undoes: undoId },
    });
    expect(restored.statusCode).toBe(200);

    const after = (await viewHere(browser)).json();
    expect(after.reset.at).toBe(5);
    expect(after.reset.left).toBe(10);
    expect((after.reset.items as { id: string }[]).map((item) => item.id)).toEqual(before);
    expect(created).toHaveLength(10);
  });

  test("a repeated answer is answered with the view even after the reset ended", async () => {
    clock = new Date("2026-12-13T09:00:00Z");
    const browser = await newAccount("repeat-answer@example.com");
    const taskId = await insertStoredTask(browser, {
      state: "with_others",
      handedOverOn: "2026-12-01",
    });
    const started = await startHere(browser);
    expect(started.json().reset.at).toBe(4);
    const id = started.json().reset.id as string;

    const first = await answerHere(browser, id, 4, taskId);
    expect(first.statusCode).toBe(200);
    expect(first.json().reset).toBeNull();

    const again = await answerHere(browser, id, 4, taskId);
    expect(again.statusCode).toBe(200);
    expect(again.json().ended.id).toBe(id);
  });
});

describe("AC-009.11 weeks after a reset day change", () => {
  test("a reset in a stretched week counts for its first day, twice counts once, and past weeks keep their dates", async () => {
    clock = new Date("2026-12-10T09:00:00Z");
    const browser = await newAccount("stretched-reset@example.com");
    // Finish a reset in the Sunday week of 6 December before any change.
    const past = (await startHere(browser)).json();
    expect(past.ended.weekStartsOn).toBe("2026-12-06");

    // On Tuesday 15 December, change reset day from Sunday to Monday (starts 21 December).
    clock = new Date("2026-12-15T09:00:00Z");
    await database.withAccount(browser.accountId, (product) =>
      changeResetDay(product, browser.accountId, "2026-12-15", 1, clock),
    );

    // On Sunday 20 December (still inside the stretched week 13–20 December):
    clock = new Date("2026-12-20T09:00:00Z");
    const view = (await viewHere(browser)).json();
    expect(view.week).toEqual({
      startsOn: "2026-12-13",
      nextStartsOn: "2026-12-21",
      counted: false,
    });

    const first = (await startHere(browser)).json();
    expect(first.ended.weekStartsOn).toBe("2026-12-13");
    expect(first.ended.alreadyCounted).toBe(false);

    const second = (await startHere(browser)).json();
    expect(second.ended.weekStartsOn).toBe("2026-12-13");
    expect(second.ended.alreadyCounted).toBe(true);

    // The earlier reset kept its original Sunday week.
    const rows = await resetsInDatabase(browser.accountId);
    expect(rows.map((row) => row.week_starts_on)).toEqual([
      "2026-12-06",
      "2026-12-13",
      "2026-12-13",
    ]);
  });

  test("a dismissed reminder stays hidden until the stretched week ends, and a new account follows the new day", async () => {
    clock = new Date("2026-12-01T09:00:00Z");
    const browser = await newAccount("dismissed-stretched@example.com");
    clock = new Date("2026-12-15T09:00:00Z");
    await database.withAccount(browser.accountId, (product) =>
      changeResetDay(product, browser.accountId, "2026-12-15", 1, clock),
    );
    expect((await summaryHere(browser)).json().line).toBe("due");
    await dismissHere(browser);
    expect((await summaryHere(browser)).json().line).toBeNull();

    // Old Sunday 20 December is still the stretched week.
    clock = new Date("2026-12-20T09:00:00Z");
    expect((await summaryHere(browser)).json().line).toBeNull();

    // Monday 21 December starts the new week.
    clock = new Date("2026-12-21T09:00:00Z");
    expect((await summaryHere(browser)).json().line).toBe("due");

    // A freshly signed-up account with a change shows its first line on the new reset day.
    clock = new Date("2026-12-14T09:00:00Z");
    const fresh = await newAccount("fresh-schedule@example.com");
    clock = new Date("2026-12-15T09:00:00Z");
    await database.withAccount(fresh.accountId, (product) =>
      changeResetDay(product, fresh.accountId, "2026-12-15", 1, clock),
    );
    clock = new Date("2026-12-20T09:00:00Z");
    expect((await summaryHere(fresh)).json().line).toBeNull();
    clock = new Date("2026-12-21T09:00:00Z");
    expect((await summaryHere(fresh)).json().line).toBe("due");
  });

  test("Resets finished counts reset weeks across a stretched and a shortened week", async () => {
    clock = new Date("2026-12-15T09:00:00Z");
    const browser = await newAccount("measure-stretched@example.com");
    const owner = real.as("owner");
    await owner
      .insertInto("reset_settings")
      .values({
        account_id: browser.accountId,
        first_week_starts_on: "2026-11-15",
        dismissed_week_starts_on: null,
      })
      .execute();

    // Stretch 2026-12-13..2026-12-25 (13 days, Saturday start 2026-12-26), then shorten 2026-12-26..2026-12-28 (3 days, Tuesday start 2026-12-29).
    await database.withAccount(browser.accountId, (product) =>
      changeResetDay(product, browser.accountId, "2026-12-19", 6, new Date("2026-12-19T09:00:00Z")),
    );
    await database.withAccount(browser.accountId, (product) =>
      changeResetDay(product, browser.accountId, "2026-12-26", 2, new Date("2026-12-26T09:00:00Z")),
    );

    // On Tuesday 2026-12-29, the 6 weeks are: 2026-12-29, 2026-12-26, 2026-12-13, 2026-12-06, 2026-11-29, 2026-11-22.
    // Notice 2026-11-22 is 37 days before 2026-12-29 (past -35 days!), so subtracting 35 days would miss it.
    await owner
      .insertInto("resets")
      .values(
        ["2026-11-22", "2026-12-13", "2026-12-26", "2026-12-29"].map((week) => ({
          id: uuidv7(),
          account_id: browser.accountId,
          started_at: new Date("2026-12-29T08:00:00Z"),
          results: ["clear", "clear", "clear", "clear", "clear"],
          finished_at: new Date("2026-12-29T08:30:00Z"),
          week_starts_on: week,
        })),
      )
      .execute();

    clock = new Date("2026-12-29T09:00:00Z");
    expect((await summaryHere(browser)).json().finished).toEqual({ weeks: 4, of: 6 });
  });
});
