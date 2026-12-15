import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import {
  changeSubject,
  hashPassword,
  type PasswordHasher,
  verifyPassword,
} from "../../src/server/features/accounts/index.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const cookieName = "__Host-taskapp-preview";
const base = new Date("2026-12-15T10:00:00Z");

let real: TestDatabase;
let database: Database;
let server: Awaited<ReturnType<typeof buildServer>>;
let clock = base;

type Hold = {
  kind: "hash" | "verify";
  password: string;
  entered: () => void;
  release: Promise<void>;
};
let holds: Hold[] = [];

function holdNext(
  kind: Hold["kind"],
  password: string,
): { entered: Promise<void>; release: () => void } {
  let markEntered!: () => void;
  const entered = new Promise<void>((resolve) => {
    markEntered = resolve;
  });
  let releaseHold!: () => void;
  const release = new Promise<void>((resolve) => {
    releaseHold = () => resolve();
  });
  holds.push({ kind, password, entered: markEntered, release });
  return { entered, release: releaseHold };
}

async function passHold(kind: Hold["kind"], password: string): Promise<void> {
  const index = holds.findIndex((hold) => hold.kind === kind && hold.password === password);
  if (index === -1) return;
  const [hold] = holds.splice(index, 1);
  hold?.entered();
  if (hold) await hold.release;
}

const hasher: PasswordHasher = {
  async hash(password, cost) {
    await passHold("hash", password);
    return hashPassword(password, cost);
  },
  async verify(password, stored) {
    await passHold("verify", password);
    return verifyPassword(password, stored);
  },
};

beforeAll(async () => {
  real = await createTestDatabase();
  database = openDatabase(real.config);
  server = await buildServer({
    database,
    config: { ...real.config, APP_ORIGINS: [origin] },
    now: () => clock,
    passwordCost: 4,
    hasher,
  });
});
afterAll(async () => {
  await server.close();
  await database.close();
  await real.drop();
});
beforeEach(() => {
  clock = base;
  holds = [];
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

type User = { email: string; token: string; accountId: string };

async function signUpWith(email: string, password = "correct horse"): Promise<User> {
  const response = await send({
    method: "POST",
    url: "/api/accounts",
    payload: { email, password, timeZone: "UTC" },
  });
  if (response.statusCode !== 201) {
    throw new Error(`sign-up answered ${response.statusCode}: ${response.body}`);
  }
  return { email, token: cookieOf(response), accountId: response.json().account.id as string };
}

async function signIn(email: string, password: string) {
  return send({ method: "POST", url: "/api/session", payload: { email, password } });
}

async function currentAccount(user: User) {
  return send({
    method: "GET",
    url: "/api/session",
    headers: { cookie: `${cookieName}=${user.token}` },
  });
}

function changeFor(user: User, currentPassword: string, newPassword: string) {
  return send({
    method: "POST",
    url: "/api/password",
    payload: { currentPassword, newPassword },
    headers: {
      cookie: `${cookieName}=${user.token}`,
      "taskapp-account": user.accountId,
    },
  });
}

function changeTriesFor(accountId: string) {
  return real
    .as("owner")
    .selectFrom("failed_tries")
    .select("id")
    .where("subject", "=", changeSubject(accountId))
    .execute();
}

async function sessionsFor(accountId: string) {
  return real
    .as("owner")
    .selectFrom("sessions")
    .select("id")
    .where("account_id", "=", accountId)
    .execute();
}

describe("AC-007.1 changing the password", () => {
  test("this session stays, other sessions end, and only the new password signs in", async () => {
    const mine = await signUpWith("change-one@example.com");
    const otherDevice = cookieOf(await signIn("change-one@example.com", "correct horse"));

    const changed = await changeFor(mine, "correct horse", "a brand new password");
    expect(changed.statusCode).toBe(204);

    expect((await currentAccount(mine)).json().account.email).toBe(mine.email);
    const theirs = await send({
      method: "GET",
      url: "/api/session",
      headers: { cookie: `${cookieName}=${otherDevice}` },
    });
    expect(theirs.json()).toEqual({ account: null });

    expect((await signIn(mine.email, "correct horse")).statusCode).toBe(401);
    expect((await signIn(mine.email, "a brand new password")).statusCode).toBe(200);
  });

  test("the new password may be the current one, and other sessions still end", async () => {
    const mine = await signUpWith("same-password@example.com");
    const otherDevice = cookieOf(await signIn("same-password@example.com", "correct horse"));

    expect((await changeFor(mine, "correct horse", "correct horse")).statusCode).toBe(204);
    expect((await currentAccount(mine)).json().account.email).toBe(mine.email);
    const theirs = await send({
      method: "GET",
      url: "/api/session",
      headers: { cookie: `${cookieName}=${otherDevice}` },
    });
    expect(theirs.json()).toEqual({ account: null });
    expect((await signIn(mine.email, "correct horse")).statusCode).toBe(200);
  });
});

describe("AC-007.3 a paused answer after a race", () => {
  test("the 10th failed sign-in says paused even when a password change won the race", async () => {
    const user = await signUpWith("sign-in-tenth-race@example.com");
    for (let i = 0; i < 9; i += 1) {
      expect((await signIn(user.email, "wrong horse")).statusCode).toBe(401);
    }
    const gate = holdNext("verify", "correct horse");
    const pending = signIn(user.email, "correct horse");
    await gate.entered;

    const changed = await changeFor(user, "correct horse", "a brand new password");
    expect(changed.statusCode).toBe(204);
    gate.release();

    const answered = await pending;
    expect(answered.statusCode).toBe(429);
    expect(answered.json()).toEqual({ code: "paused", minutes: 15 });
  });
});

describe("AC-007.2 a password change that doesn't work", () => {
  test("a wrong current password says so and changes nothing", async () => {
    const mine = await signUpWith("wrong-current@example.com");
    const otherDevice = cookieOf(await signIn("wrong-current@example.com", "correct horse"));

    const answer = await changeFor(mine, "wrong horse", "a brand new password");
    expect(answer.statusCode).toBe(422);
    expect(answer.json()).toEqual({ code: "invalid", fields: { currentPassword: "wrong" } });

    expect((await currentAccount(mine)).json().account.email).toBe(mine.email);
    const theirs = await send({
      method: "GET",
      url: "/api/session",
      headers: { cookie: `${cookieName}=${otherDevice}` },
    });
    expect(theirs.json().account.email).toBe(mine.email);
    expect((await signIn(mine.email, "correct horse")).statusCode).toBe(200);
    expect((await signIn(mine.email, "a brand new password")).statusCode).toBe(401);
  });

  test("a wrong new length is said at once, checked before the current password, and is never a try", async () => {
    const mine = await signUpWith("length-first@example.com");

    const short = await changeFor(mine, "wrong horse", "nine char");
    expect(short.statusCode).toBe(422);
    expect(short.json()).toEqual({
      code: "invalid",
      fields: { newPassword: "too_short" },
    });
    const long = await changeFor(mine, "correct horse", "a".repeat(129));
    expect(long.statusCode).toBe(422);
    expect(long.json()).toEqual({
      code: "invalid",
      fields: { newPassword: "too_long" },
    });

    expect(await changeTriesFor(mine.accountId)).toEqual([]);
    expect((await currentAccount(mine)).json().account.email).toBe(mine.email);
  });

  test("10 wrong current passwords pause changing, even with the right one, separately from sign-in", async () => {
    const mine = await signUpWith("change-pause@example.com");
    for (let i = 0; i < 9; i += 1) {
      const wrong = await changeFor(mine, "wrong horse", "a brand new password");
      expect(wrong.statusCode).toBe(422);
      expect(wrong.json()).toEqual({ code: "invalid", fields: { currentPassword: "wrong" } });
    }
    const tenth = await changeFor(mine, "wrong horse", "a brand new password");
    expect(tenth.statusCode).toBe(429);
    expect(tenth.json()).toEqual({ code: "paused", minutes: 15 });

    clock = new Date(base.getTime() + 5 * 60 * 1000);
    const refused = await changeFor(mine, "correct horse", "a brand new password");
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toEqual({ code: "paused", minutes: 10 });

    // Sign-in is not paused by the change count.
    expect((await signIn(mine.email, "correct horse")).statusCode).toBe(200);
  });

  test("a sign-in pause does not pause changing the password, and a change starts its own count again", async () => {
    const mine = await signUpWith("separate-counts@example.com");
    for (let i = 0; i < 10; i += 1) await signIn(mine.email, "wrong horse");
    expect((await signIn(mine.email, "correct horse")).statusCode).toBe(429);

    for (let i = 0; i < 9; i += 1) {
      expect((await changeFor(mine, "wrong horse", "a brand new password")).statusCode).toBe(422);
    }
    expect((await changeFor(mine, "correct horse", "a brand new password")).statusCode).toBe(204);
    expect(await changeTriesFor(mine.accountId)).toEqual([]);
    for (let i = 0; i < 9; i += 1) {
      expect((await changeFor(mine, "wrong horse", "another brand new password")).statusCode).toBe(
        422,
      );
    }
  });

  test("two changes at once from one browser: one wins and the other is told its password changed", async () => {
    const mine = await signUpWith("two-changes@example.com");
    const [first, second] = await Promise.all([
      changeFor(mine, "correct horse", "first new password"),
      changeFor(mine, "correct horse", "second new password"),
    ]);
    expect([first.statusCode, second.statusCode].sort()).toEqual([204, 422]);
    const loser = first.statusCode === 422 ? first : second;
    expect(loser.json()).toEqual({ code: "invalid", fields: { currentPassword: "wrong" } });

    const firstSignIn = await signIn(mine.email, "first new password");
    const secondSignIn = await signIn(mine.email, "second new password");
    expect([firstSignIn.statusCode, secondSignIn.statusCode].sort()).toEqual([200, 401]);
    expect((await currentAccount(mine)).json().account.email).toBe(mine.email);
  });

  test("two devices changing at once: one wins and the other is signed out", async () => {
    const mine = await signUpWith("two-devices@example.com");
    const theirs: User = {
      email: mine.email,
      token: cookieOf(await signIn(mine.email, "correct horse")),
      accountId: mine.accountId,
    };
    const [first, second] = await Promise.all([
      changeFor(mine, "correct horse", "first new password"),
      changeFor(theirs, "correct horse", "second new password"),
    ]);
    expect([first.statusCode, second.statusCode].sort()).toEqual([204, 401]);
    const loser = first.statusCode === 401 ? first : second;
    expect(loser.json()).toEqual({ code: "signed_out" });
  });

  test("signing out in another tab while the change is being prepared changes nothing", async () => {
    const mine = await signUpWith("signed-out-midway@example.com");
    const gate = holdNext("hash", "brand new password");
    const pending = changeFor(mine, "correct horse", "brand new password");
    await gate.entered;

    const out = await send({
      method: "DELETE",
      url: "/api/session",
      headers: {
        cookie: `${cookieName}=${mine.token}`,
        "taskapp-account": mine.accountId,
      },
    });
    expect(out.statusCode).toBe(204);
    gate.release();

    const changed = await pending;
    expect(changed.statusCode).toBe(401);
    expect(changed.json()).toEqual({ code: "signed_out" });
    expect((await signIn(mine.email, "correct horse")).statusCode).toBe(200);
    expect((await signIn(mine.email, "brand new password")).statusCode).toBe(401);
  });

  test("a change from another account's page is refused and changes nothing", async () => {
    const mine = await signUpWith("second-a@example.com");
    const other = await signUpWith("second-b@example.com");

    const refused = await send({
      method: "POST",
      url: "/api/password",
      payload: { currentPassword: "correct horse", newPassword: "a brand new password" },
      headers: {
        cookie: `${cookieName}=${mine.token}`,
        "taskapp-account": other.accountId,
      },
    });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({ code: "other_account" });
    expect((await signIn(mine.email, "correct horse")).statusCode).toBe(200);
  });

  test("a sign-in held open during a change leaves no session and says the details don't match", async () => {
    const mine = await signUpWith("held-sign-in@example.com");
    const gate = holdNext("verify", "correct horse");
    const pendingSignIn = signIn(mine.email, "correct horse");
    await gate.entered;

    let changed: Awaited<ReturnType<typeof changeFor>>;
    try {
      changed = await changeFor(mine, "correct horse", "a brand new password");
      expect(changed.statusCode).toBe(204);
    } finally {
      gate.release();
    }

    const answered = await pendingSignIn;
    expect(answered.statusCode).toBe(401);
    expect(answered.json()).toEqual({ code: "wrong_details" });
    expect(answered.headers["set-cookie"]).toBeUndefined();
    expect(await sessionsFor(mine.accountId)).toHaveLength(1);
    expect((await currentAccount(mine)).json().account.email).toBe(mine.email);
  });
});
