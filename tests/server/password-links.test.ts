import { createHash } from "node:crypto";
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import type { Tables } from "../../src/server/db/tables.ts";
import {
  changeSubject,
  deleteExpiredLinks,
  hashPassword,
  makePasswordLink,
  type PasswordHasher,
  signInSubject,
  verifyPassword,
} from "../../src/server/features/accounts/index.ts";
import { buildServer } from "../../src/server/http/build-server.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const origin = "https://taskapp.test";
const cookieName = "__Host-taskapp-preview";
const base = new Date("2026-12-15T11:00:00Z");
const hour = 60 * 60 * 1000;

let real: TestDatabase;
let database: Database;
let owner: Kysely<Tables>;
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
  owner = real.as("owner");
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

async function currentAccount(token: string) {
  return send({
    method: "GET",
    url: "/api/session",
    headers: { cookie: `${cookieName}=${token}` },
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

function checkLink(secret: string) {
  return send({
    method: "POST",
    url: "/api/password-links/check",
    payload: { secret },
  });
}

function sendLinkUse(secret: string, newPassword: string, oldToken?: string) {
  return send({
    method: "POST",
    url: "/api/password-links/use",
    payload: { secret, newPassword },
    ...(oldToken ? { headers: { cookie: `${cookieName}=${oldToken}` } } : {}),
  });
}

async function linkFor(email: string, when = clock) {
  const made = await makePasswordLink(owner, { email, now: when });
  if (!made.ok) throw new Error(`no link for ${email}`);
  return made;
}

function expectDead(response: { statusCode: number; json: () => unknown }) {
  expect(response.statusCode).toBe(410);
  expect(response.json()).toEqual({ code: "link_ended" });
}

function sessionsFor(accountId: string) {
  return owner.selectFrom("sessions").select("id").where("account_id", "=", accountId).execute();
}

function triesFor(subject: Buffer) {
  return owner.selectFrom("failed_tries").select("id").where("subject", "=", subject).execute();
}

describe("AC-007.4 making a reset link", () => {
  test("stores only a hash, changes nothing else, and a newer link replaces the older one", async () => {
    const user = await signUpWith("link-store@example.com");
    const first = await makePasswordLink(owner, {
      email: "  LINK-STORE@Example.com ",
      now: clock,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.email).toBe("link-store@example.com");
    expect(first.secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.expiresAt).toEqual(new Date(base.getTime() + hour));

    const stored = await owner
      .selectFrom("password_links")
      .selectAll()
      .where("account_id", "=", user.accountId)
      .execute();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.secret_hash).toEqual(createHash("sha256").update(first.secret).digest());
    expect(stored[0]?.secret_hash).toHaveLength(32);
    expect(stored[0]?.expires_at).toEqual(first.expiresAt);
    const raw = await sql<{ text: string }>`
      select row_to_json(password_links)::text as text from password_links
      where account_id = ${user.accountId}
    `.execute(owner);
    expect(raw.rows[0]?.text).not.toContain(first.secret);

    // Making a link leaves the password and sessions alone.
    expect((await currentAccount(user.token)).json().account.email).toBe(user.email);
    expect((await signIn(user.email, "correct horse")).statusCode).toBe(200);

    const newer = await makePasswordLink(owner, {
      email: user.email,
      now: new Date(clock.getTime() + 1000),
    });
    expect(newer.ok).toBe(true);
    if (!newer.ok) return;
    expect(newer.secret).not.toBe(first.secret);
    expectDead(await checkLink(first.secret));
    expectDead(await sendLinkUse(first.secret, "a brand new password"));
    expect((await checkLink(newer.secret)).statusCode).toBe(200);
    expect((await signIn(user.email, "correct horse")).statusCode).toBe(200);

    const rows = await owner
      .selectFrom("password_links")
      .selectAll()
      .where("account_id", "=", user.accountId)
      .execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.secret_hash).toEqual(createHash("sha256").update(newer.secret).digest());
  });

  test("old links are deleted and fresh ones stay", async () => {
    const oldAccount = await signUpWith("link-old@example.com");
    const freshAccount = await signUpWith("link-fresh@example.com");
    await linkFor(oldAccount.email, new Date(base.getTime() - hour));
    await linkFor(freshAccount.email, new Date(base.getTime() - 1000));

    await deleteExpiredLinks(database.accounts, base);
    const rows = await owner
      .selectFrom("password_links")
      .select("account_id")
      .where("account_id", "in", [oldAccount.accountId, freshAccount.accountId])
      .execute();
    expect(rows.map((row) => row.account_id)).toEqual([freshAccount.accountId]);
  });

  test("an email with no account says no account and makes no link", async () => {
    const before = await owner.selectFrom("password_links").selectAll().execute();
    expect(await makePasswordLink(owner, { email: "nobody-link@example.com", now: clock })).toEqual(
      { ok: false, code: "no_account" },
    );
    expect(await owner.selectFrom("password_links").selectAll().execute()).toHaveLength(
      before.length,
    );
  });
});

describe("AC-007.5 using a reset link", () => {
  test("checking, a wrong length and a malformed body do not use the link up", async () => {
    const user = await signUpWith("check-link@example.com");
    const link = await linkFor(user.email);

    const checked = await checkLink(link.secret);
    expect(checked.statusCode).toBe(200);
    expect(checked.json()).toEqual({ email: user.email });
    expect((await checkLink(link.secret)).statusCode).toBe(200);

    const short = await sendLinkUse(link.secret, "nine char");
    expect(short.statusCode).toBe(422);
    expect(short.json()).toEqual({ code: "invalid", fields: { newPassword: "too_short" } });
    const long = await sendLinkUse(link.secret, "a".repeat(129));
    expect(long.statusCode).toBe(422);
    expect(long.json()).toEqual({ code: "invalid", fields: { newPassword: "too_long" } });

    expectDead(await send({ method: "POST", url: "/api/password-links/check", payload: {} }));
    expectDead(
      await send({
        method: "POST",
        url: "/api/password-links/check",
        payload: { secret: "a".repeat(201) },
      }),
    );
    expectDead(
      await send({
        method: "POST",
        url: "/api/password-links/use",
        payload: { secret: link.secret },
      }),
    );
    expectDead(
      await send({
        method: "POST",
        url: "/api/password-links/use",
        payload: { secret: link.secret, newPassword: 42 },
      }),
    );
    expect((await checkLink(link.secret)).statusCode).toBe(200);

    const used = await sendLinkUse(link.secret, "a brand new password");
    expect(used.statusCode).toBe(200);
  });

  test("using a link signs this browser in, ends every earlier session, and sets the new password", async () => {
    const user = await signUpWith("use-link@example.com");
    const otherDevice = cookieOf(await signIn(user.email, "correct horse"));
    const link = await linkFor(user.email);

    const used = await sendLinkUse(link.secret, "a brand new password", user.token);
    expect(used.statusCode).toBe(200);
    expect(used.json()).toEqual({
      account: { id: user.accountId, email: user.email },
    });
    const fresh = cookieOf(used);
    expect(fresh).not.toBe(user.token);
    expect(fresh).not.toBe(otherDevice);

    expect((await currentAccount(fresh)).json().account.email).toBe(user.email);
    expect((await currentAccount(user.token)).json()).toEqual({ account: null });
    expect((await currentAccount(otherDevice)).json()).toEqual({ account: null });

    // A tab on the same account carries on with the new cookie.
    const places = await send({
      method: "GET",
      url: "/api/places",
      headers: {
        cookie: `${cookieName}=${fresh}`,
        "taskapp-account": user.accountId,
      },
    });
    expect(places.statusCode).toBe(200);

    expect((await signIn(user.email, "correct horse")).statusCode).toBe(401);
    expect((await signIn(user.email, "a brand new password")).statusCode).toBe(200);
  });

  test("a signed-out browser is signed in, and a browser on another account moves to this one", async () => {
    const signedOut = await signUpWith("signed-out-use@example.com");
    const linkOne = await linkFor(signedOut.email);
    const fromNowhere = await sendLinkUse(linkOne.secret, "a brand new password");
    expect(fromNowhere.statusCode).toBe(200);
    expect((await currentAccount(cookieOf(fromNowhere))).json().account.email).toBe(
      signedOut.email,
    );

    const accountA = await signUpWith("another-a@example.com");
    const accountB = await signUpWith("another-b@example.com");
    const linkA = await linkFor(accountA.email);
    const moved = await sendLinkUse(linkA.secret, "a different password", accountB.token);
    expect(moved.statusCode).toBe(200);
    expect(moved.json().account.id).toBe(accountA.accountId);
    const fresh = cookieOf(moved);

    expect((await currentAccount(fresh)).json().account.id).toBe(accountA.accountId);
    expect((await currentAccount(accountA.token)).json()).toEqual({ account: null });

    // A tab left open on the other account is told it is another account (AC-001.12).
    const otherTab = await send({
      method: "GET",
      url: "/api/places",
      headers: {
        cookie: `${cookieName}=${fresh}`,
        "taskapp-account": accountB.accountId,
      },
    });
    expect(otherTab.statusCode).toBe(409);
    expect(otherTab.json()).toEqual({ code: "other_account" });

    const sameTab = await send({
      method: "GET",
      url: "/api/places",
      headers: {
        cookie: `${cookieName}=${fresh}`,
        "taskapp-account": accountA.accountId,
      },
    });
    expect(sameTab.statusCode).toBe(200);
    expect((await signIn(accountB.email, "correct horse")).statusCode).toBe(200);
  });

  test("two devices using one link at the same moment: one sets the password, the other is told", async () => {
    const user = await signUpWith("two-link-users@example.com");
    const link = await linkFor(user.email);
    const gate = holdNext("hash", "first new password");
    const first = sendLinkUse(link.secret, "first new password");
    await gate.entered;

    const second = await sendLinkUse(link.secret, "second new password");
    expect(second.statusCode).toBe(200);
    gate.release();
    expectDead(await first);

    expect((await signIn(user.email, "first new password")).statusCode).toBe(401);
    expect((await signIn(user.email, "second new password")).statusCode).toBe(200);
  });

  test("a change in Settings at the same moment: the link wins, and Settings is told it's signed out", async () => {
    const user = await signUpWith("settings-loses@example.com");
    const link = await linkFor(user.email);
    const gate = holdNext("hash", "settings new password");
    const pendingChange = changeFor(user, "correct horse", "settings new password");
    await gate.entered;

    const used = await sendLinkUse(link.secret, "link new password");
    expect(used.statusCode).toBe(200);
    gate.release();
    const changed = await pendingChange;
    expect(changed.statusCode).toBe(401);
    expect(changed.json()).toEqual({ code: "signed_out" });

    expect((await signIn(user.email, "settings new password")).statusCode).toBe(401);
    expect((await signIn(user.email, "link new password")).statusCode).toBe(200);
  });

  test("a change in Settings at the same moment: Settings wins, and the link is told it ended", async () => {
    const user = await signUpWith("settings-wins@example.com");
    const link = await linkFor(user.email);
    const gate = holdNext("hash", "link new password");
    const pendingUse = sendLinkUse(link.secret, "link new password");
    await gate.entered;

    const changed = await changeFor(user, "correct horse", "settings new password");
    expect(changed.statusCode).toBe(204);
    gate.release();
    const used = await pendingUse;
    expectDead(used);

    expect((await signIn(user.email, "link new password")).statusCode).toBe(401);
    expect((await signIn(user.email, "settings new password")).statusCode).toBe(200);
    expectDead(await checkLink(link.secret));
  });

  test("a sign-in held open during a link use leaves no session behind", async () => {
    const user = await signUpWith("held-link-signin@example.com");
    const link = await linkFor(user.email);
    const gate = holdNext("verify", "correct horse");
    const pendingSignIn = signIn(user.email, "correct horse");
    await gate.entered;

    const used = await sendLinkUse(link.secret, "a brand new password");
    expect(used.statusCode).toBe(200);
    gate.release();
    const answered = await pendingSignIn;
    expect(answered.statusCode).toBe(401);
    expect(answered.json()).toEqual({ code: "wrong_details" });
    expect(answered.headers["set-cookie"]).toBeUndefined();
    expect(await sessionsFor(user.accountId)).toHaveLength(1);
  });

  test("using a link ends both pauses for that account", async () => {
    const user = await signUpWith("link-pauses@example.com");
    for (let i = 0; i < 10; i += 1) await signIn(user.email, "wrong horse");
    expect((await signIn(user.email, "correct horse")).statusCode).toBe(429);

    for (let i = 0; i < 10; i += 1) {
      const answer = await changeFor(user, "wrong horse", "a valid new password");
      if (i < 9) expect(answer.statusCode).toBe(422);
      else expect(answer.statusCode).toBe(429);
    }

    const link = await linkFor(user.email);
    const used = await sendLinkUse(link.secret, "the link password");
    expect(used.statusCode).toBe(200);
    expect(await triesFor(signInSubject(user.email))).toEqual([]);
    expect(await triesFor(changeSubject(user.accountId))).toEqual([]);

    expect((await signIn(user.email, "the link password")).statusCode).toBe(200);
    const fresh: User = {
      email: user.email,
      token: cookieOf(used),
      accountId: user.accountId,
    };
    expect((await changeFor(fresh, "the link password", "changed again password")).statusCode).toBe(
      204,
    );
  });
});

describe("AC-007.6 a link that no longer works", () => {
  test("a link works at 59:59 and not at exactly 1 hour", async () => {
    const justInTime = await signUpWith("expires-just-in-time@example.com");
    const tooLate = await signUpWith("expires-too-late@example.com");
    const inTimeLink = await linkFor(justInTime.email, base);
    const lateLink = await linkFor(tooLate.email, base);

    clock = new Date(base.getTime() + hour - 1000);
    const used = await sendLinkUse(inTimeLink.secret, "a brand new password");
    expect(used.statusCode).toBe(200);
    expect(used.json().account.id).toBe(justInTime.accountId);

    clock = new Date(base.getTime() + hour);
    expectDead(await checkLink(lateLink.secret));
    expectDead(await sendLinkUse(lateLink.secret, "another new password"));
    expect((await signIn(tooLate.email, "correct horse")).statusCode).toBe(200);
  });

  test("every dead cause gives the same answer and changes nothing", async () => {
    // Mistyped.
    const mistyped = await signUpWith("dead-mistyped@example.com");
    expectDead(await checkLink("not-a-real-secret"));
    expectDead(await sendLinkUse("not-a-real-secret", "a brand new password"));
    expect((await signIn(mistyped.email, "correct horse")).statusCode).toBe(200);

    // Already used.
    const usedUp = await signUpWith("dead-used@example.com");
    const usedLink = await linkFor(usedUp.email);
    const firstUse = await sendLinkUse(usedLink.secret, "a brand new password");
    expect(firstUse.statusCode).toBe(200);
    const reused = await sendLinkUse(usedLink.secret, "another new password");
    expectDead(reused);
    expect(reused.headers["set-cookie"]).toBeUndefined();
    // A dead link never costs password work: even a wrong length is ruled out first.
    expectDead(await sendLinkUse(usedLink.secret, "nine char"));
    expect((await signIn(usedUp.email, "a brand new password")).statusCode).toBe(200);
    expect((await signIn(usedUp.email, "another new password")).statusCode).toBe(401);

    // Replaced by a newer one.
    const replaced = await signUpWith("dead-replaced@example.com");
    const oldLink = await linkFor(replaced.email);
    await linkFor(replaced.email, new Date(clock.getTime() + 1000));
    expectDead(await checkLink(oldLink.secret));
    expectDead(await sendLinkUse(oldLink.secret, "a brand new password"));
    expect((await signIn(replaced.email, "correct horse")).statusCode).toBe(200);

    // For a removed account.
    const removed = await signUpWith("dead-removed@example.com");
    const removedLink = await linkFor(removed.email);
    await owner.deleteFrom("accounts").where("id", "=", removed.accountId).execute();
    expectDead(await checkLink(removedLink.secret));
    expectDead(await sendLinkUse(removedLink.secret, "a brand new password"));
  });
});
