import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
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

type Sent = {
  method: "GET" | "POST" | "DELETE";
  url: string;
  payload?: unknown;
  headers?: Record<string, string>;
};

async function send({ method, url, payload, headers = {} }: Sent) {
  return server.inject({
    method,
    url,
    headers: { origin, ...headers },
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
}

function cookieOf(response: { cookies: { name: string; value: string }[] }): string {
  const cookie = response.cookies.find(({ name }) => name === cookieName);
  if (!cookie) throw new Error("no session cookie was sent");
  return cookie.value;
}

function cookieHeader(token: string): Record<string, string> {
  return { cookie: `${cookieName}=${token}` };
}

async function signUp(email: string, password = "correct horse") {
  return send({
    method: "POST",
    url: "/api/accounts",
    payload: { email, password, timeZone: "Asia/Kolkata" },
  });
}

async function signIn(email: string, password = "correct horse") {
  return send({ method: "POST", url: "/api/session", payload: { email, password } });
}

describe("AC-001.1 signing up over HTTP", () => {
  test("answers 201 with the account and a safe cookie", async () => {
    const response = await signUp("  New@Example.com ");
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.account.email).toBe("New@Example.com");
    expect(typeof body.account.id).toBe("string");

    const raw = String(response.headers["set-cookie"]);
    expect(raw).toContain(`${cookieName}=`);
    expect(raw).toContain("Secure");
    expect(raw).toContain("HttpOnly");
    expect(raw).toContain("SameSite=Strict");
    expect(raw).toContain("Path=/");
    expect(raw).toContain("Max-Age=2592000");
  });

  test("a used email answers 409 email_used", async () => {
    expect((await signUp("taken@example.com")).statusCode).toBe(201);
    const again = await signUp(" TAKEN@Example.COM ");
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ code: "email_used" });
  });

  test("bad details answer 422 with the fields, and create nothing", async () => {
    const email = await signUp("not an email");
    expect(email.statusCode).toBe(422);
    expect(email.json()).toEqual({ code: "invalid", fields: { email: "invalid" } });

    const password = await signUp("short@example.com", "nine char");
    expect(password.statusCode).toBe(422);
    expect(password.json()).toEqual({ code: "invalid", fields: { password: "too_short" } });
  });
});

describe("AC-001.2 and AC-001.3 sessions over HTTP", () => {
  test("session tells the browser who this page is for", async () => {
    expect((await send({ method: "GET", url: "/api/session" })).json()).toEqual({ account: null });

    const signedUp = await signUp("who@example.com");
    const token = cookieOf(signedUp);
    const response = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader(token),
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().account.email).toBe("who@example.com");
  });

  test("an unknown session cookie is cleared and reads as signed out", async () => {
    const response = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader("not-a-real-token"),
    });
    expect(response.json()).toEqual({ account: null });
    expect(String(response.headers["set-cookie"])).toContain("Expires=Thu, 01 Jan 1970");
  });

  test("signing in ends this browser's old session", async () => {
    await signUp("ends@example.com");
    const first = await signIn("ends@example.com");
    expect(first.statusCode).toBe(200);
    const firstToken = cookieOf(first);

    const second = await send({
      method: "POST",
      url: "/api/session",
      payload: { email: "ends@example.com", password: "correct horse" },
      headers: cookieHeader(firstToken),
    });
    expect(second.statusCode).toBe(200);

    const old = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader(firstToken),
    });
    expect(old.json()).toEqual({ account: null });
  });

  test("a wrong email and a wrong password answer the same", async () => {
    await signUp("same@example.com");
    const wrongEmail = await signIn("nobody@example.com", "correct horse");
    const wrongPassword = await signIn("same@example.com", "wrong horse");
    expect(wrongEmail.statusCode).toBe(401);
    expect(wrongPassword.statusCode).toBe(401);
    expect(wrongEmail.json()).toEqual({ code: "wrong_details" });
    expect(wrongPassword.json()).toEqual({ code: "wrong_details" });
  });

  test("use over an hour old sends the cookie again with a fresh 30 days", async () => {
    const signedUp = await signUp("renew@example.com");
    const token = cookieOf(signedUp);

    clock = new Date("2026-12-13T10:02:00Z");
    const response = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader(token),
    });
    expect(response.statusCode).toBe(200);
    const raw = String(response.headers["set-cookie"]);
    expect(raw).toContain(`${cookieName}=`);
    expect(raw).toContain("Max-Age=2592000");

    const session = await real
      .as("owner")
      .selectFrom("sessions")
      .select("last_used_at")
      .where("token_hash", "=", createHash("sha256").update(token).digest())
      .executeTakeFirstOrThrow();
    expect(session.last_used_at).toEqual(clock);
  });
});

describe("AC-001.2 signing out", () => {
  test("ends this browser's session and leaves another device signed in", async () => {
    await signUp("device-one@example.com");
    const thisBrowser = await signIn("device-one@example.com");
    const otherDevice = await signIn("device-one@example.com");
    const mine = cookieOf(thisBrowser);
    const theirs = cookieOf(otherDevice);
    const accountId = thisBrowser.json().account.id as string;

    const out = await send({
      method: "DELETE",
      url: "/api/session",
      headers: { ...cookieHeader(mine), "taskapp-account": accountId },
    });
    expect(out.statusCode).toBe(204);
    expect(String(out.headers["set-cookie"])).toContain("Expires=Thu, 01 Jan 1970");

    expect(
      (await send({ method: "GET", url: "/api/session", headers: cookieHeader(mine) })).json(),
    ).toEqual({ account: null });

    const still = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader(theirs),
    });
    expect(still.json().account.email).toBe("device-one@example.com");
  });

  test("if signing out can't reach the server, nothing is ended here", async () => {
    // The browser cannot make the request at all; the server's job is only to do nothing on a refusal.
    await signUp("unreachable@example.com");
    const signed = await signIn("unreachable@example.com");
    const token = cookieOf(signed);
    const accountId = signed.json().account.id as string;

    const refused = await send({
      method: "DELETE",
      url: "/api/session",
      headers: {
        ...cookieHeader(token),
        "taskapp-account": accountId,
        origin: "https://other.test",
      },
    });
    expect(refused.statusCode).toBe(403);
    const still = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader(token),
    });
    expect(still.json().account.email).toBe("unreachable@example.com");
  });
});

describe("AC-001.12 a page opened for another account", () => {
  test("a missing session comes first, then a missing or other account", async () => {
    await signUp("tab-a@example.com");
    await signUp("tab-b@example.com");
    const signed = await signIn("tab-a@example.com");
    const token = cookieOf(signed);
    const accountA = signed.json().account.id as string;
    const accountB = (
      await real
        .as("owner")
        .selectFrom("accounts")
        .select("id")
        .where("email_key", "=", "tab-b@example.com")
        .executeTakeFirstOrThrow()
    ).id;

    expect((await send({ method: "DELETE", url: "/api/session" })).statusCode).toBe(401);

    for (const account of [undefined, accountB]) {
      const headers: Record<string, string> = cookieHeader(token);
      if (account) headers["taskapp-account"] = account;
      const refused = await send({ method: "DELETE", url: "/api/session", headers });
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toEqual({ code: "other_account" });
    }

    // Nothing was done: the session is still there for the account whose page this is.
    const still = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader(token),
    });
    expect(still.json().account.id).toBe(accountA);
  });
});

describe("AC-007.3 pause over HTTP", () => {
  test("the 10th wrong answer says paused, the right password is refused, and signed-in people carry on", async () => {
    clock = new Date("2026-12-13T12:00:00Z");
    const email = "pause-route@example.com";
    const signedUp = await signUp(email);
    expect(signedUp.statusCode).toBe(201);
    const token = cookieOf(signedUp);

    for (let i = 0; i < 9; i += 1) {
      const attempt = await signIn(email, "wrong horse");
      expect(attempt.statusCode).toBe(401);
      expect(attempt.json()).toEqual({ code: "wrong_details" });
    }
    const tenth = await signIn(email, "wrong horse");
    expect(tenth.statusCode).toBe(429);
    expect(tenth.json()).toEqual({ code: "paused", minutes: 15 });

    clock = new Date("2026-12-13T12:05:00Z");
    const refused = await signIn(email, "correct horse");
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toEqual({ code: "paused", minutes: 10 });

    const still = await send({
      method: "GET",
      url: "/api/session",
      headers: cookieHeader(token),
    });
    expect(still.statusCode).toBe(200);
    expect(still.json().account.email).toBe(email);
  });

  test("a new server still pauses", async () => {
    clock = new Date("2026-12-13T13:00:00Z");
    const email = "restart@example.com";
    expect((await signUp(email)).statusCode).toBe(201);
    for (let i = 0; i < 10; i += 1) await signIn(email, "wrong horse");

    const rebuilt = await buildServer({
      database,
      config: { ...real.config, APP_ORIGINS: [origin] },
      now: () => clock,
      passwordCost: 4,
    });
    try {
      const refused = await rebuilt.inject({
        method: "POST",
        url: "/api/session",
        headers: { origin },
        payload: { email, password: "correct horse" },
      });
      expect(refused.statusCode).toBe(429);
      expect(refused.json()).toEqual({ code: "paused", minutes: 15 });
    } finally {
      await rebuilt.close();
    }
  });
});

describe("AC-001.10 own addresses", () => {
  test("a change from another address, or none, is refused before anything else", async () => {
    const other = await send({
      method: "POST",
      url: "/api/session",
      payload: { email: "a@example.com", password: "whatever" },
      headers: { origin: "https://another-app.tailbfa444.ts.net:10443" },
    });
    expect(other.statusCode).toBe(403);
    expect(other.json()).toEqual({ code: "wrong_address" });

    const none = await server.inject({
      method: "POST",
      url: "/api/session",
      payload: { email: "a@example.com", password: "whatever" },
    });
    expect(none.statusCode).toBe(403);

    const nearMiss = await send({
      method: "POST",
      url: "/api/accounts",
      payload: { email: "not an email" },
      headers: { origin: "http://127.0.0.1:4310" },
    });
    expect(nearMiss.statusCode).toBe(403);
  });

  test("reading a page needs no address", async () => {
    expect((await server.inject("/api/session")).statusCode).toBe(200);
  });
});
