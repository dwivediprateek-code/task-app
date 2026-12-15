import type { RouteOptions } from "fastify";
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
