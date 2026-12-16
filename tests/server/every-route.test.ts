import type { RouteOptions } from "fastify";
import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

/**
 * R-002 and AC-001.4: every route has a try from a second account, or is on this short list.
 * The tries themselves are in tests/server/task-routes.test.ts and tests/server/session-routes.test.ts.
 */
const publicRoutes = [
  "GET /api/health",
  "GET /api/session",
  "POST /api/session",
  "POST /api/accounts",
  "POST /api/password-links/check",
  "POST /api/password-links/use",
];
const triedFromSecondAccount = [
  "DELETE /api/session",
  "POST /api/password",
  "GET /api/places",
  "POST /api/places",
  "PATCH /api/places/:id",
  "POST /api/places/:id/colour",
  "POST /api/places/:id/position",
  "GET /api/places/:id/tasks",
  "DELETE /api/places/:id",
  "GET /api/projects",
  "GET /api/projects/:id",
  "PATCH /api/projects/:id",
  "POST /api/projects/:id/move",
  "POST /api/projects/:id/restore",
  "POST /api/projects",
  "POST /api/projects/:id/steps",
  "GET /api/resets",
  "GET /api/resets/summary",
  "POST /api/resets",
  "POST /api/resets/dismiss",
  "POST /api/resets/:id/answers",
  "POST /api/resets/:id/end",
  "POST /api/resets/:id/redo",
  "POST /api/resets/:id/steps/:step",
  "GET /api/settings",
  "PUT /api/settings/time-zone",
  "PUT /api/settings/reset-day",
  "GET /api/tasks",
  "GET /api/tasks/:id",
  "GET /api/tasks/counts",
  "PATCH /api/tasks/:id",
  "POST /api/tasks",
  "POST /api/tasks/:id/done",
  "POST /api/tasks/:id/move",
  "POST /api/tasks/:id/restore",
  "POST /api/tasks/:id/sort",
  "POST /api/tasks/:id/undo-card",
  "POST /api/tasks/:id/undo-done",
];

let real: TestDatabase;
let database: Database;

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
});
afterAll(async () => {
  await database.close();
  await real.drop();
});

test("every /api route is public or tried from a second account", async () => {
  const registered: string[] = [];
  const server = await buildServer({
    database,
    config: real.config,
    passwordCost: 4,
    onRoute: (route: RouteOptions) => {
      const methods = Array.isArray(route.method) ? route.method : [route.method ?? "GET"];
      for (const method of methods) {
        // HEAD comes with GET and changes nothing, so it needs no try of its own.
        if (method !== "HEAD") registered.push(`${method} ${route.url}`);
      }
    },
  });
  await server.ready();
  await server.close();

  const api = registered.filter((route) => route.split(" ")[1]?.startsWith("/api")).sort();
  expect(api).toContain("GET /api/tasks");
  expect(api).toContain("POST /api/tasks");

  for (const route of api) {
    const known = publicRoutes.includes(route) || triedFromSecondAccount.includes(route);
    expect(known, `${route} needs a try from a second account, or a place on the public list`).toBe(
      true,
    );
  }
  for (const route of [...publicRoutes, ...triedFromSecondAccount]) {
    expect(api, `${route} is listed but no longer exists`).toContain(route);
  }
});

test("AC-009.13 every new places and settings route is isolated from a second account", async () => {
  const origin = "https://taskapp.test";
  const cookieName = "__Host-taskapp-preview";
  const server = await buildServer({
    database,
    config: { ...real.config, APP_ORIGINS: [origin] },
    now: () => new Date("2026-12-15T10:00:00Z"),
    passwordCost: 4,
  });
  try {
    const signUp = async (email: string) => {
      const res = await server.inject({
        method: "POST",
        url: "/api/accounts",
        headers: { origin },
        payload: { email, password: "correct horse", timeZone: "UTC" },
      });
      const id = res.json().account.id as string;
      const token = res.cookies.find((c) => c.name === cookieName)?.value as string;
      return {
        id,
        headers: { origin, cookie: `${cookieName}=${token}`, "taskapp-account": id },
      };
    };

    const first = await signUp("first-every@example.com");
    const second = await signUp("second-every@example.com");

    const firstPlaces = (
      await server.inject({ method: "GET", url: "/api/places", headers: first.headers })
    ).json() as { id: string }[];
    const firstPlaceId = firstPlaces[0]?.id as string;

    // Second account trying every place route with first's place ID gets 404 (or 409 id_taken on POST).
    expect(
      (
        await server.inject({
          method: "POST",
          url: "/api/places",
          headers: second.headers,
          payload: { id: firstPlaceId, name: "Try", colour: "pink" },
        })
      ).statusCode,
    ).toBe(409);
    expect(
      (
        await server.inject({
          method: "PATCH",
          url: `/api/places/${firstPlaceId}`,
          headers: second.headers,
          payload: { name: "Renamed" },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await server.inject({
          method: "POST",
          url: `/api/places/${firstPlaceId}/colour`,
          headers: second.headers,
          payload: { colour: "pink" },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await server.inject({
          method: "POST",
          url: `/api/places/${firstPlaceId}/position`,
          headers: second.headers,
          payload: { position: 0 },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await server.inject({
          method: "GET",
          url: `/api/places/${firstPlaceId}/tasks`,
          headers: second.headers,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await server.inject({
          method: "DELETE",
          url: `/api/places/${firstPlaceId}`,
          headers: second.headers,
        })
      ).statusCode,
    ).toBe(404);

    // Second account changing settings never affects first's settings, and mismatched account header is refused.
    expect(
      (
        await server.inject({
          method: "PUT",
          url: "/api/settings/time-zone",
          headers: second.headers,
          payload: { timeZone: "Asia/Tokyo" },
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await server.inject({
          method: "PUT",
          url: "/api/settings/reset-day",
          headers: second.headers,
          payload: { day: 3 },
        })
      ).statusCode,
    ).toBe(200);
    const firstSettings = (
      await server.inject({ method: "GET", url: "/api/settings", headers: first.headers })
    ).json();
    expect(firstSettings).toEqual({
      timeZone: "UTC",
      today: "2026-12-15",
      resetDay: { day: 7, change: null },
    });

    // Using second's cookie with first's account header is refused on all three settings routes.
    const wrongAccount = { ...second.headers, "taskapp-account": first.id };
    for (const [method, url, payload] of [
      ["GET", "/api/settings", undefined],
      ["PUT", "/api/settings/time-zone", { timeZone: "Asia/Tokyo" }],
      ["PUT", "/api/settings/reset-day", { day: 2 }],
      ["POST", "/api/places", { id: uuidv7(), name: "Sneaky", colour: "pink" }],
    ] as const) {
      const res = await server.inject({
        method,
        url,
        headers: wrongAccount,
        ...(payload ? { payload } : {}),
      });
      expect(res.statusCode, `${method} ${url}`).toBe(409);
    }
  } finally {
    await server.close();
  }
});
