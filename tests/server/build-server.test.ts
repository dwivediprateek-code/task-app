import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { readAppVersion } from "../../src/server/app-version.ts";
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

test("AC-010.10 the version is read from the built screens, and dev when missing", async () => {
  const folder = await mkdtemp(join(tmpdir(), "taskapp-version-"));
  try {
    expect(readAppVersion(folder)).toBe("dev");
    await writeFile(join(folder, "version.json"), "{not json");
    expect(readAppVersion(folder)).toBe("dev");
    await writeFile(join(folder, "version.json"), JSON.stringify({ version: "v-test" }));
    expect(readAppVersion(folder)).toBe("v-test");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("AC-010.10 every answer carries the version and the worker files are never cached", async () => {
  const folder = await mkdtemp(join(tmpdir(), "taskapp-screens-"));
  await writeFile(join(folder, "version.json"), JSON.stringify({ version: "v-test" }));
  await writeFile(join(folder, "index.html"), "<!doctype html><p>screen</p>");
  await writeFile(join(folder, "sw.js"), "self.addEventListener('fetch', () => {});");
  await writeFile(join(folder, "manifest.webmanifest"), JSON.stringify({ name: "Task app" }));
  await writeFile(join(folder, "icon.svg"), "<svg xmlns='http://www.w3.org/2000/svg'></svg>");
  const server = await buildServer({
    database: { ...database, isUp: async () => true },
    config: real.config,
    screens: folder,
  });
  try {
    const api = await server.inject("/api/health");
    expect(api.headers["taskapp-version"]).toBe("v-test");

    const origin = real.config.APP_ORIGINS[0] ?? "http://127.0.0.1:4310";
    const error = await server.inject({
      method: "POST",
      url: "/api/session",
      headers: { origin },
      payload: {},
    });
    expect(error.statusCode).toBe(422);
    expect(error.headers["taskapp-version"]).toBe("v-test");

    const missing = await server.inject("/api/not-here");
    expect(missing.statusCode).toBe(404);
    expect(missing.headers["taskapp-version"]).toBe("v-test");

    const notFound = await server.inject({
      method: "POST",
      url: "/not-here",
      headers: { origin },
      payload: {},
    });
    expect(notFound.statusCode).toBe(404);
    expect(notFound.headers["taskapp-version"]).toBe("v-test");

    const file = await server.inject("/icon.svg");
    expect(file.statusCode).toBe(200);
    expect(file.headers["taskapp-version"]).toBe("v-test");

    const screen = await server.inject("/ready");
    expect(screen.statusCode).toBe(200);
    expect(String(screen.headers["content-type"])).toContain("text/html");
    expect(screen.headers["taskapp-version"]).toBe("v-test");
    expect(screen.headers["cache-control"]).toBe("no-cache");
    expect(screen.headers["content-security-policy"]).toContain("default-src 'self'");

    for (const url of ["/sw.js", "/version.json", "/manifest.webmanifest"]) {
      const answer = await server.inject(url);
      expect(answer.statusCode, url).toBe(200);
      expect(answer.headers["cache-control"], url).toBe("no-cache");
      expect(answer.headers["taskapp-version"], url).toBe("v-test");
      expect(answer.headers["content-security-policy"], url).toContain("default-src 'self'");
    }
  } finally {
    await server.close();
    await rm(folder, { recursive: true, force: true });
  }
});
