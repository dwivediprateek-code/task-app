// Started by Playwright: the built app on its own port over HTTPS, with its own throwaway database.
// HTTPS because the sign-in cookie always asks for it, so tests run what we ship (AC-001.10).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { openDatabase } from "../../src/server/db/open-database.ts";
import {
  accountForRemoval,
  makePasswordLink,
  removeAccount,
} from "../../src/server/features/accounts/index.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase } from "../test-database.ts";

const folder = await mkdtemp(join(tmpdir(), "taskapp-cert-"));
const keyFile = join(folder, "key.pem");
const certFile = join(folder, "cert.pem");
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    keyFile,
    "-out",
    certFile,
    "-days",
    "2",
    "-subj",
    "/CN=127.0.0.1",
    "-addext",
    "subjectAltName=IP:127.0.0.1",
  ],
  { stdio: "ignore" },
);
const https = { key: await readFile(keyFile), cert: await readFile(certFile) };
await rm(folder, { recursive: true, force: true });

// A fixed name, so a run that was cut short is cleaned up by the next one.
const testDatabase = await createTestDatabase("test_browser");
const database = openDatabase(testDatabase.config);
const config = {
  ...testDatabase.config,
  APP_ORIGINS: ["https://127.0.0.1:4330"],
};
const server = await buildServer({ database, config, https });

// AC-010.10 test-only: a browser context with this cookie gets the second built version, so a
// single test can watch a clean tab switch versions while other tests keep using the first.
const secondScreens = join(import.meta.dirname, "../../dist/web-v2");
const firstVersion = (
  JSON.parse(readFileSync(join(import.meta.dirname, "../../dist/web/version.json"), "utf8")) as {
    version: string;
  }
).version;
function wantsSecondVersion(headers: { cookie?: string | undefined }): boolean {
  return /(?:^|;\s*)taskapp-test-version=2(?:;|$)/.test(headers.cookie ?? "");
}
const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};
function blocksTaskPosts(headers: { cookie?: string | undefined }): boolean {
  return /(?:^|;\s*)taskapp-test-block-tasks=1(?:;|$)/.test(headers.cookie ?? "");
}
server.addHook("onRequest", async (request, reply) => {
  if (
    blocksTaskPosts(request.headers) &&
    request.method === "POST" &&
    request.url.split("?")[0] === "/api/tasks"
  ) {
    reply.header("taskapp-version", wantsSecondVersion(request.headers) ? "test-v2" : firstVersion);
    return reply.code(503).send({ code: "server_error" });
  }
  if (!wantsSecondVersion(request.headers)) return;
  if (request.method !== "GET" && request.method !== "HEAD") return;
  const path = decodeURIComponent(request.url.split("?")[0] ?? "/");
  if (path.startsWith("/api") || path.startsWith("/test")) return;
  let file = join(secondScreens, path === "/" ? "index.html" : path.slice(1));
  if (!existsSync(file) || !statSync(file).isFile()) {
    if (path.startsWith("/assets/") || extname(path) !== "") {
      return reply.code(404).send({ code: "not_found" });
    }
    file = join(secondScreens, "index.html");
  }
  const type = contentTypes[extname(file)] ?? "application/octet-stream";
  reply.header("content-type", type);
  if (
    type.startsWith("text/html") ||
    path === "/sw.js" ||
    path === "/version.json" ||
    path === "/manifest.webmanifest"
  ) {
    reply.header("cache-control", "no-cache");
  }
  return reply.code(200).send(readFileSync(file));
});
// AC-010.6 test-only: a browser context with this cookie gets files that vary by Origin, as some
// servers and proxies send, so a test proves the worker still finds them offline.
function wantsVary(headers: { cookie?: string | undefined }): boolean {
  return /(?:^|;\s*)taskapp-test-vary=1(?:;|$)/.test(headers.cookie ?? "");
}
server.addHook("onSend", async (request, reply) => {
  if (wantsSecondVersion(request.headers)) reply.header("taskapp-version", "test-v2");
  if (wantsVary(request.headers) && !request.url.startsWith("/api")) reply.header("vary", "Origin");
});

// Test-only routes that never exist in the product (design, "Tests and the calendar"). They set a
// task's days and an account's time zone, which the app itself only does a day at a time.
const owner = testDatabase.as("owner");
server.post("/test/dates", async (request, reply) => {
  const body = request.body as {
    taskId?: string;
    dueOn?: string | null;
    bringBackOn?: string | null;
    handedOverOn?: string | null;
    lastLookedAt?: string | null;
  };
  if (!body?.taskId) return reply.code(422).send({ code: "invalid" });
  await owner
    .updateTable("tasks")
    .set({
      ...(body.dueOn === undefined ? {} : { due_on: body.dueOn }),
      ...(body.bringBackOn === undefined ? {} : { bring_back_on: body.bringBackOn }),
      ...(body.handedOverOn === undefined ? {} : { handed_over_on: body.handedOverOn }),
      ...(body.lastLookedAt === undefined
        ? {}
        : { last_looked_at: body.lastLookedAt === null ? null : new Date(body.lastLookedAt) }),
    })
    .where("id", "=", body.taskId)
    .execute();
  return { ok: true };
});

// The reset's calendar: sign-up day, first week, when the unfinished reset started, and weeks
// that already count. It never exists in the product.
server.post("/test/reset-state", async (request, reply) => {
  const accountId = request.headers["taskapp-account"];
  const body = request.body as {
    signUpOn?: string;
    firstWeek?: string | null;
    resetStartedAt?: string;
    countedWeeks?: string[];
  };
  if (typeof accountId !== "string") return reply.code(422).send({ code: "invalid" });

  if (body.signUpOn) {
    await owner
      .updateTable("accounts")
      .set({ created_at: new Date(`${body.signUpOn}T12:00:00Z`) })
      .where("id", "=", accountId)
      .execute();
  }

  if (body.firstWeek !== undefined) {
    await owner
      .insertInto("reset_settings")
      .values({
        account_id: accountId,
        first_week_starts_on: body.firstWeek,
        dismissed_week_starts_on: null,
      })
      .onConflict((conflict) =>
        conflict.column("account_id").doUpdateSet({ first_week_starts_on: body.firstWeek ?? null }),
      )
      .execute();
  }

  if (body.resetStartedAt) {
    const row = await owner
      .selectFrom("resets")
      .select("id")
      .where("account_id", "=", accountId)
      .where("finished_at", "is", null)
      .orderBy("started_at", "desc")
      .executeTakeFirst();
    if (row) {
      await owner
        .updateTable("resets")
        .set({ started_at: new Date(body.resetStartedAt) })
        .where("id", "=", row.id)
        .execute();
    } else {
      await owner
        .insertInto("resets")
        .values({
          id: randomUUID(),
          account_id: accountId,
          started_at: new Date(body.resetStartedAt),
          results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
          finished_at: null,
          week_starts_on: null,
        })
        .execute();
    }
  }

  for (const week of body.countedWeeks ?? []) {
    await owner
      .insertInto("resets")
      .values({
        id: randomUUID(),
        account_id: accountId,
        started_at: new Date(`${week}T12:00:00Z`),
        results: ["clear", "clear", "clear", "clear", "clear"],
        finished_at: new Date(`${week}T12:30:00Z`),
        week_starts_on: week,
      })
      .execute();
  }

  return { ok: true };
});

server.post("/test/time-zone", async (request, reply) => {
  const accountId = request.headers["taskapp-account"];
  const body = request.body as { timeZone?: string };
  if (typeof accountId !== "string" || !body?.timeZone) {
    return reply.code(422).send({ code: "invalid" });
  }
  await owner
    .updateTable("accounts")
    .set({ time_zone: body.timeZone })
    .where("id", "=", accountId)
    .execute();
  return { ok: true };
});

// Makes a reset link for a browser test. It never exists in the product.
server.post("/test/password-link", async (request, reply) => {
  const body = request.body as { email?: string };
  if (typeof body?.email !== "string") return reply.code(422).send({ code: "invalid" });
  const made = await makePasswordLink(owner, { email: body.email, now: new Date() });
  if (!made.ok) return reply.code(404).send({ code: "no_account" });
  return { email: made.email, secret: made.secret, expiresAt: made.expiresAt };
});

// Removes an account for a browser test. It never exists in the product.
server.post("/test/remove-account", async (request, reply) => {
  const body = request.body as { email?: string };
  if (typeof body?.email !== "string") return reply.code(422).send({ code: "invalid" });
  const account = await accountForRemoval(owner, body.email);
  if (!account) return reply.code(404).send({ code: "no_account" });
  const removed = await removeAccount(owner, {
    accountId: account.id,
    emailKey: account.emailKey,
  });
  if (!removed.ok) return reply.code(404).send({ code: "no_account" });
  return { ok: true };
});

process.once("SIGTERM", () => {
  void server
    .close()
    .then(() => database.close())
    .then(() => testDatabase.drop());
});

await server.listen({ host: "127.0.0.1", port: 4330 });
