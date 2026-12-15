import { afterAll, beforeAll, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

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

const build = (up: boolean) =>
  buildServer({
    database: { ...database, isUp: async () => up },
    config: real.config,
  });

test.each([
  { up: true, code: 200, database: "connected" },
  { up: false, code: 503, database: "unreachable" },
])("health says $database", async ({ up, code, database: state }) => {
  const server = await build(up);
  const response = await server.inject("/api/health");
  expect(response.statusCode).toBe(code);
  expect(response.json()).toEqual({ database: state });
  await server.close();
});

// specs/architecture.md, "Sharing this computer with other apps"
test("N-003 no header acts on the owner's other apps", async () => {
  const server = await build(true);
  for (const url of ["/api/health", "/missing"]) {
    const { headers } = await server.inject(url);
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers).not.toHaveProperty("strict-transport-security");
    expect(headers).not.toHaveProperty("clear-site-data");
  }
  await server.close();
});

test("answers that can hold a person's data are never cached", async () => {
  const server = await build(true);
  const response = await server.inject("/api/health");
  expect(response.headers["cache-control"]).toBe("no-store");
  await server.close();
});

test("a screen is never cached", async () => {
  const server = await build(true);
  const response = await server.inject("/unsorted");
  if (String(response.headers["content-type"]).startsWith("text/html")) {
    expect(response.headers["cache-control"]).toBe("no-cache");
  }
  await server.close();
});

// The browser tests need two routes the product must never have (design, "Tests and the calendar").
test("the product server has no test-only route", async () => {
  const server = await build(true);
  for (const url of [
    "/test/dates",
    "/test/time-zone",
    "/test/reset-state",
    "/test/password-link",
    "/test/remove-account",
  ]) {
    const response = await server.inject({
      method: "POST",
      url,
      headers: { origin: "http://127.0.0.1:4310" },
      payload: {},
    });
    expect(response.statusCode).toBe(404);
  }
  await server.close();
});
