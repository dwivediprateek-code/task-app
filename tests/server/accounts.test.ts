import { createHash } from "node:crypto";
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { openDatabase } from "../../src/server/db/open-database.ts";
import type { Tables } from "../../src/server/db/tables.ts";
import {
  endSession,
  hashPassword,
  type PasswordHasher,
  readSession,
  signIn,
  signInSubject,
  signUp,
  startSession,
  verifyPassword,
} from "../../src/server/features/accounts/index.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const cost = 4;
const now = new Date("2026-12-13T09:00:00Z");
const day = 24 * 60 * 60 * 1000;
const hour = 60 * 60 * 1000;

let real: TestDatabase;
let owner: Kysely<Tables>;
let database: ReturnType<typeof openDatabase>;
let unknownEmailHash: string;
let calls: { hash: number; verify: number };
let hasher: PasswordHasher;

/** Counts the password work, so "the same work" is checked by calls and not by timing. */
function count(): void {
  calls = { hash: 0, verify: 0 };
}
count();

const at = (from: Date, milliseconds: number): Date => new Date(from.getTime() + milliseconds);

function signUpHere(overrides: {
  email: string;
  password?: string;
  timeZone?: unknown;
  oldToken?: string;
  when?: Date;
}) {
  return signUp({
    accounts: database.accounts,
    hasher,
    passwordCost: cost,
    now: overrides.when ?? now,
    email: overrides.email,
    password: overrides.password ?? "correct horse",
    timeZone: overrides.timeZone ?? "UTC",
    ...(overrides.oldToken ? { oldToken: overrides.oldToken } : {}),
  });
}

beforeAll(async () => {
  real = await createTestDatabase();
  owner = real.as("owner");
  database = openDatabase(real.config);
  hasher = {
    hash: (password, rounds) => {
      calls.hash += 1;
      return hashPassword(password, rounds);
    },
    verify: (password, stored) => {
      calls.verify += 1;
      return verifyPassword(password, stored);
    },
  };
  unknownEmailHash = await hashPassword("not anyone's password", cost);
});

afterAll(async () => {
  await database.close();
  await real.drop();
});

const accountRows = () => owner.selectFrom("accounts").selectAll().execute();

describe("AC-001.1 creating an account", () => {
  test("saves the account, five places and a session together", async () => {
    const result = await signUpHere({ email: "  Ada@Example.com ", timeZone: "Asia/Calcutta" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const account = await owner
      .selectFrom("accounts")
      .selectAll()
      .where("id", "=", result.account.id)
      .executeTakeFirstOrThrow();
    expect(account.email).toBe("Ada@Example.com");
    expect(account.email_key).toBe("ada@example.com");
    expect(account.time_zone).toBe("Asia/Calcutta");
    expect(account.password_hash.startsWith(`scrypt$${cost}$8$1$`)).toBe(true);
    expect(account.created_at).toEqual(now);

    const places = await owner
      .selectFrom("places")
      .selectAll()
      .where("account_id", "=", result.account.id)
      .orderBy("position")
      .execute();
    expect(places.map((place) => place.name)).toEqual([
      "Computer",
      "Calls",
      "Errands",
      "Home",
      "Anywhere",
    ]);
    expect(places.map((place) => place.is_anywhere)).toEqual([false, false, false, false, true]);

    const sessions = await owner
      .selectFrom("sessions")
      .selectAll()
      .where("account_id", "=", result.account.id)
      .execute();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.token_hash).toEqual(createHash("sha256").update(result.token).digest());
    expect(sessions[0]?.last_used_at).toEqual(now);
  });

  test("a used email says so, whatever its capitals or surrounding spaces", async () => {
    expect((await signUpHere({ email: "used@example.com" })).ok).toBe(true);
    for (const spelling of ["  USED@Example.COM  ", "used@example.com"]) {
      expect(await signUpHere({ email: spelling })).toEqual({ ok: false, code: "email_used" });
    }
    const rows = await accountRows();
    expect(rows.filter((row) => row.email_key === "used@example.com")).toHaveLength(1);
  });

  test("a badly formed email or a wrong password length says which field, and creates nothing", async () => {
    const before = await accountRows();

    expect(await signUpHere({ email: "not an email" })).toEqual({
      ok: false,
      code: "invalid",
      fields: { email: "invalid" },
    });
    expect(await signUpHere({ email: "short@example.com", password: "nine char" })).toEqual({
      ok: false,
      code: "invalid",
      fields: { password: "too_short" },
    });
    expect(await signUpHere({ email: "long@example.com", password: "a".repeat(129) })).toEqual({
      ok: false,
      code: "invalid",
      fields: { password: "too_long" },
    });

    expect(await accountRows()).toHaveLength(before.length);
  });

  test("pressing the button twice makes one account", async () => {
    const [first, second] = await Promise.all([
      signUpHere({ email: "twice@example.com" }),
      signUpHere({ email: "twice@example.com" }),
    ]);
    expect([first.ok, second.ok].sort()).toEqual([false, true]);

    const mine = (await accountRows()).filter((row) => row.email_key === "twice@example.com");
    expect(mine).toHaveLength(1);
    const places = await owner
      .selectFrom("places")
      .selectAll()
      .where("account_id", "=", mine[0]?.id ?? "")
      .execute();
    expect(places).toHaveLength(5);
  });

  test("a failure halfway leaves no account and no places", async () => {
    const placesBefore = await owner.selectFrom("places").selectAll().execute();
    // Take away the accounts role's permission to add places, so sign-up fails after the account.
    await sql`revoke insert on places from taskapp_accounts`.execute(owner);
    try {
      await expect(signUpHere({ email: "halfway@example.com" })).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await sql`grant insert on places to taskapp_accounts`.execute(owner);
    }

    const rows = await accountRows();
    expect(rows.filter((row) => row.email_key === "halfway@example.com")).toHaveLength(0);
    expect(await owner.selectFrom("places").selectAll().execute()).toHaveLength(
      placesBefore.length,
    );
  });

  test("a time zone the server doesn't know becomes UTC, and a number of hours is refused", async () => {
    for (const [email, zone, expected] of [
      ["zone-one@example.com", "+05:30", "UTC"],
      ["zone-two@example.com", "Mars/Olympus", "UTC"],
      ["zone-three@example.com", "Asia/Kolkata", "Asia/Kolkata"],
      ["zone-four@example.com", "Asia/Calcutta", "Asia/Calcutta"],
    ] as const) {
      const result = await signUpHere({ email, timeZone: zone });
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const account = await owner
        .selectFrom("accounts")
        .select("time_zone")
        .where("id", "=", result.account.id)
        .executeTakeFirstOrThrow();
      expect(account.time_zone).toBe(expected);
    }
  });
});

describe("AC-001.3 staying signed in", () => {
  test("29 days unused is still signed in, 30 is not", async () => {
    const still = await signUpHere({ email: "stay@example.com" });
    expect(still.ok).toBe(true);
    if (!still.ok) return;
    expect(
      await readSession(database.accounts, { token: still.token, now: at(now, 29 * day) }),
    ).not.toBeNull();

    // A separate session, because using the first one above notes the use and restarts its 30 days.
    const gone = await signUpHere({ email: "gone@example.com" });
    expect(gone.ok).toBe(true);
    if (!gone.ok) return;
    expect(
      await readSession(database.accounts, { token: gone.token, now: at(now, 30 * day) }),
    ).toBeNull();
  });

  test("use is noted at most once an hour, and says when to send the cookie again", async () => {
    const result = await signUpHere({ email: "hourly@example.com" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(
      await readSession(database.accounts, { token: result.token, now: at(now, 59 * 60 * 1000) }),
    ).toEqual({ accountId: result.account.id, renewed: false });
    expect(
      await readSession(database.accounts, { token: result.token, now: at(now, 61 * 60 * 1000) }),
    ).toEqual({ accountId: result.account.id, renewed: true });

    const session = await owner
      .selectFrom("sessions")
      .select("last_used_at")
      .where("account_id", "=", result.account.id)
      .executeTakeFirstOrThrow();
    expect(session.last_used_at).toEqual(at(now, 61 * 60 * 1000));
  });
});

describe("AC-001.2 signing in and out", () => {
  test("a wrong email and a wrong password answer the same after the same work", async () => {
    expect((await signUpHere({ email: "work@example.com" })).ok).toBe(true);

    count();
    expect(
      await signIn({
        accounts: database.accounts,
        hasher,
        now,
        email: "nobody@example.com",
        password: "whatever",
        unknownEmailHash,
      }),
    ).toEqual({ ok: false, code: "wrong_details" });
    expect(calls.verify).toBe(1);

    count();
    expect(
      await signIn({
        accounts: database.accounts,
        hasher,
        now,
        email: "work@example.com",
        password: "wrong horse",
        unknownEmailHash,
      }),
    ).toEqual({ ok: false, code: "wrong_details" });
    expect(calls.verify).toBe(1);
  });

  test("the right details work from any keyboard", async () => {
    expect(
      (await signUpHere({ email: "keyboard@example.com", password: "ｐａｓｓｗｏｒｄ１２" })).ok,
    ).toBe(true);
    const result = await signIn({
      accounts: database.accounts,
      hasher,
      now,
      email: "  KEYBOARD@Example.com ",
      password: "password12",
      unknownEmailHash,
    });
    expect(result.ok).toBe(true);
  });

  test("signing in ends this browser's old session, and leaves other devices signed in", async () => {
    const first = await signUpHere({ email: "again@example.com" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = await signIn({
      accounts: database.accounts,
      hasher,
      now: at(now, hour),
      email: "again@example.com",
      password: "correct horse",
      unknownEmailHash,
      oldToken: first.token,
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(
      await readSession(database.accounts, { token: first.token, now: at(now, 2 * hour) }),
    ).toBeNull();
    expect(
      await readSession(database.accounts, { token: second.token, now: at(now, 2 * hour) }),
    ).not.toBeNull();

    // Another device's session isn't in this browser's cookie, so signing in here leaves it alone.
    const other = await signIn({
      accounts: database.accounts,
      hasher,
      now: at(now, 2 * hour),
      email: "again@example.com",
      password: "correct horse",
      unknownEmailHash,
    });
    expect(other.ok).toBe(true);
    expect(
      await readSession(database.accounts, { token: second.token, now: at(now, 3 * hour) }),
    ).not.toBeNull();
  });

  test("signing out ends that session on the server", async () => {
    const result = await signUpHere({ email: "out@example.com" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    await endSession(database.accounts, result.token);
    expect(await readSession(database.accounts, { token: result.token, now })).toBeNull();
  });

  test("old sessions are cleaned up within a day of running out", async () => {
    const result = await signUpHere({ email: "expired@example.com" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { deleteExpiredSessions } = await import("../../src/server/features/accounts/index.ts");
    await deleteExpiredSessions(database.accounts, at(now, 31 * day));
    const sessions = await owner
      .selectFrom("sessions")
      .select("id")
      .where("account_id", "=", result.account.id)
      .execute();
    expect(sessions).toHaveLength(0);
  });
});

describe("AC-007.3 pause after failed tries", () => {
  function signInAttempt(email: string, password: string, when = now) {
    return signIn({
      accounts: database.accounts,
      hasher,
      now: when,
      email,
      password,
      unknownEmailHash,
    });
  }

  function rowsFor(email: string) {
    return owner
      .selectFrom("failed_tries")
      .select("id")
      .where("subject", "=", signInSubject(email))
      .execute();
  }

  test("the 10th wrong answer says paused, and the right password is then refused", async () => {
    const email = "pause@example.com";
    expect((await signUpHere({ email })).ok).toBe(true);
    for (let i = 0; i < 9; i += 1) {
      expect(await signInAttempt(email, "wrong horse")).toEqual({
        ok: false,
        code: "wrong_details",
      });
    }
    expect(await signInAttempt(email, "wrong horse")).toEqual({
      ok: false,
      code: "paused",
      minutes: 15,
    });

    count();
    expect(await signInAttempt(email, "correct horse", at(now, 5 * 60 * 1000))).toEqual({
      ok: false,
      code: "paused",
      minutes: 10,
    });
    expect(calls.verify).toBe(0);
    expect(await rowsFor(email)).toHaveLength(10);
  });

  test("tries during a pause don't extend it, and afterwards the count starts again from none", async () => {
    const email = "not-longer@example.com";
    expect((await signUpHere({ email })).ok).toBe(true);
    for (let i = 0; i < 10; i += 1) await signInAttempt(email, "wrong horse");
    expect(await rowsFor(email)).toHaveLength(10);

    expect(await signInAttempt(email, "wrong horse", at(now, 10 * 60 * 1000))).toEqual({
      ok: false,
      code: "paused",
      minutes: 5,
    });
    expect(await rowsFor(email)).toHaveLength(10);

    expect(await signInAttempt(email, "wrong horse", at(now, 15 * 60 * 1000))).toEqual({
      ok: false,
      code: "wrong_details",
    });
    expect((await signInAttempt(email, "correct horse", at(now, 15 * 60 * 1000))).ok).toBe(true);
    expect(await rowsFor(email)).toEqual([]);
  });

  test("a right password clears the count", async () => {
    const email = "right-clears@example.com";
    expect((await signUpHere({ email })).ok).toBe(true);
    for (let i = 0; i < 9; i += 1) await signInAttempt(email, "wrong horse");
    expect((await signInAttempt(email, "correct horse")).ok).toBe(true);
    expect(await rowsFor(email)).toEqual([]);

    for (let i = 0; i < 9; i += 1) {
      expect(await signInAttempt(email, "wrong horse")).toEqual({
        ok: false,
        code: "wrong_details",
      });
    }
    expect((await signInAttempt(email, "correct horse")).ok).toBe(true);
  });

  test("an unknown email gives the same answers after the same password work", async () => {
    const known = "known-pause@example.com";
    const unknown = "nobody-pause@example.com";
    expect((await signUpHere({ email: known })).ok).toBe(true);

    count();
    for (let i = 0; i < 10; i += 1) {
      const fromUnknown = await signInAttempt(unknown, "wrong horse");
      const fromKnown = await signInAttempt(known, "wrong horse");
      expect(fromUnknown).toEqual(fromKnown);
    }
    expect(calls.verify).toBe(20);
    expect(await signInAttempt(unknown, "correct horse")).toEqual({
      ok: false,
      code: "paused",
      minutes: 15,
    });
    expect(await signInAttempt(known, "correct horse")).toEqual({
      ok: false,
      code: "paused",
      minutes: 15,
    });
  });

  test("a badly formed email is never counted", async () => {
    const before = await owner.selectFrom("failed_tries").select("id").execute();
    count();
    expect(await signInAttempt("not an email", "wrong horse")).toEqual({
      ok: false,
      code: "wrong_details",
    });
    expect(calls.verify).toBe(1);
    for (let i = 0; i < 12; i += 1) {
      expect(await signInAttempt("not an email", "wrong horse")).toEqual({
        ok: false,
        code: "wrong_details",
      });
    }
    expect(await owner.selectFrom("failed_tries").select("id").execute()).toHaveLength(
      before.length,
    );
  });

  test("another email, signed-in people and sign-up are unaffected", async () => {
    const paused = "paused-one@example.com";
    const signedUp = await signUpHere({ email: paused });
    expect(signedUp.ok).toBe(true);
    if (!signedUp.ok) return;
    for (let i = 0; i < 10; i += 1) await signInAttempt(paused, "wrong horse");
    expect(await signInAttempt(paused, "correct horse")).toEqual({
      ok: false,
      code: "paused",
      minutes: 15,
    });

    expect(await readSession(database.accounts, { token: signedUp.token, now })).not.toBeNull();
    expect((await signUpHere({ email: "other-safe@example.com" })).ok).toBe(true);
    expect((await signInAttempt("other-safe@example.com", "correct horse")).ok).toBe(true);
    expect((await signUpHere({ email: "new-while-paused@example.com" })).ok).toBe(true);
  });
});

test("a session token is random and only its hash is stored", async () => {
  const account = await owner.selectFrom("accounts").select("id").executeTakeFirstOrThrow();
  const { token } = await startSession(database.accounts, { accountId: account.id, now });
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const stored = await owner
    .selectFrom("sessions")
    .select("token_hash")
    .where("token_hash", "=", createHash("sha256").update(token).digest())
    .executeTakeFirst();
  expect(stored).toBeDefined();
});
