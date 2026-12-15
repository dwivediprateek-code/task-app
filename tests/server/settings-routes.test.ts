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
let clock = new Date("2026-12-15T20:00:00Z");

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
  return { token, accountId };
}

function headersOf(browser: Browser): Record<string, string> {
  return { origin, cookie: `${cookieName}=${browser.token}`, "taskapp-account": browser.accountId };
}

function getSettings(browser: Browser) {
  return server.inject({ method: "GET", url: "/api/settings", headers: headersOf(browser) });
}

function putTimeZone(browser: Browser, timeZone: unknown) {
  return server.inject({
    method: "PUT",
    url: "/api/settings/time-zone",
    headers: headersOf(browser),
    payload: { timeZone },
  });
}

function putResetDay(browser: Browser, day: unknown) {
  return server.inject({
    method: "PUT",
    url: "/api/settings/reset-day",
    headers: headersOf(browser),
    payload: { day },
  });
}

describe("AC-009.9 time zone settings", () => {
  test("reads time zone, today and reset day", async () => {
    clock = new Date("2026-12-15T20:00:00Z");
    const browser = await newAccount("read-settings@example.com", "Europe/London");
    const response = await getSettings(browser);
    expect(response.statusCode).toBe(200);
    expect(response.headers["taskapp-today"]).toBe("2026-12-15");
    expect(response.json()).toEqual({
      timeZone: "Europe/London",
      today: "2026-12-15",
      resetDay: { day: 7, change: null },
    });
  });

  test("refuses unknown, offset and empty zones, and accepts an older IANA name", async () => {
    clock = new Date("2026-12-15T20:00:00Z");
    const browser = await newAccount("zones@example.com", "UTC");

    for (const bad of ["", "   ", "Mars/Olympus", "+05:30", "-04:00", "UTC ", 123, null]) {
      const refused = await putTimeZone(browser, bad);
      expect(refused.statusCode, String(bad)).toBe(400);
      expect(refused.json()).toEqual({ code: "unknown_time_zone" });
    }
    expect((await getSettings(browser)).json().timeZone).toBe("UTC");

    // Older IANA name accepted.
    const oldName = await putTimeZone(browser, "Asia/Calcutta");
    expect(oldName.statusCode).toBe(200);
    expect(oldName.json().timeZone).toBe("Asia/Calcutta");
    expect(oldName.json().today).toBe("2026-12-16");
    expect(oldName.headers["taskapp-today"]).toBe("2026-12-16");
  });

  test("today moves with the zone, dates stay the same, and a Later task brought back stays in Unsorted", async () => {
    // 20:00 UTC on 15 Dec is 01:30 on 16 Dec in Asia/Kolkata and 15:00 on 15 Dec in America/New_York.
    clock = new Date("2026-12-15T20:00:00Z");
    const browser = await newAccount("travel@example.com", "America/New_York");

    // Create a Later task with bring_back_on = 2026-12-16 (tomorrow in New York).
    const taskId = uuidv7();
    await server.inject({
      method: "POST",
      url: "/api/tasks",
      headers: headersOf(browser),
      payload: { id: taskId, words: "Pack passport" },
    });
    const moved = await server.inject({
      method: "POST",
      url: `/api/tasks/${taskId}/move`,
      headers: headersOf(browser),
      payload: { changeId: uuidv7(), to: "later", bringBackOn: "2026-12-16", dueOn: "2026-12-18" },
    });
    expect(moved.statusCode).toBe(200);

    // Still in Later in New York (today is 2026-12-15).
    const beforeLater = await server.inject({
      method: "GET",
      url: "/api/tasks?state=later",
      headers: headersOf(browser),
    });
    expect(beforeLater.json().map((row: { id: string }) => row.id)).toContain(taskId);

    // Switch to Asia/Kolkata -> today is 2026-12-16 -> bringBackForAccount brings it back to Unsorted!
    const changed = await putTimeZone(browser, "Asia/Kolkata");
    expect(changed.statusCode).toBe(200);
    expect(changed.json().today).toBe("2026-12-16");

    const unsorted = await server.inject({
      method: "GET",
      url: "/api/tasks?state=unsorted",
      headers: headersOf(browser),
    });
    expect(unsorted.json().map((row: { id: string }) => row.id)).toContain(taskId);

    // Switch back to America/New_York (today is 2026-12-15 again): task stays in Unsorted!
    const back = await putTimeZone(browser, "America/New_York");
    expect(back.statusCode).toBe(200);
    expect(back.json().today).toBe("2026-12-15");

    const stillUnsorted = await server.inject({
      method: "GET",
      url: "/api/tasks?state=unsorted",
      headers: headersOf(browser),
    });
    expect(stillUnsorted.json().map((row: { id: string }) => row.id)).toContain(taskId);
  });
});

describe("AC-009.10 and AC-009.12 reset day settings", () => {
  test("change, replace, cancel, repeat, invalid day, and account isolation", async () => {
    clock = new Date("2026-12-15T09:00:00Z");
    const mine = await newAccount("reset-day-mine@example.com", "UTC");
    const theirs = await newAccount("reset-day-theirs@example.com", "UTC");

    // Invalid days refused.
    for (const bad of [0, 8, 1.5, "1", null]) {
      expect((await putResetDay(mine, bad)).statusCode).toBe(400);
    }

    // Tuesday 15 Dec -> choose Monday (1): waiting change starting 21 Dec.
    const first = await putResetDay(mine, 1);
    expect(first.statusCode).toBe(200);
    expect(first.json().resetDay).toEqual({
      day: 7,
      change: { day: 1, startsOn: "2026-12-21", thisWeekEndsOn: "2026-12-20" },
    });

    // Repeat with the same day changes nothing more.
    const repeat = await putResetDay(mine, 1);
    expect(repeat.statusCode).toBe(200);
    expect(repeat.json().resetDay).toEqual(first.json().resetDay);

    // Replace with Thursday (4): starts 17 Dec.
    const replaced = await putResetDay(mine, 4);
    expect(replaced.statusCode).toBe(200);
    expect(replaced.json().resetDay).toEqual({
      day: 7,
      change: { day: 4, startsOn: "2026-12-17", thisWeekEndsOn: "2026-12-16" },
    });

    // Another account is unaffected.
    expect((await getSettings(theirs)).json().resetDay).toEqual({ day: 7, change: null });

    // Choosing the old day (Sunday = 7) cancels the pending change.
    const cancelled = await putResetDay(mine, 7);
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().resetDay).toEqual({ day: 7, change: null });
  });
});
