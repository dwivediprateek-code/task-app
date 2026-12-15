import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Database, openDatabase } from "../../src/server/db/open-database.ts";
import {
  changeSubject,
  deleteOldTries,
  forgetTries,
  minutesPaused,
  pausedNow,
  pauseMs,
  reserveTry,
  signInSubject,
  triesAllowed,
} from "../../src/server/features/accounts/index.ts";
import { createTestDatabase, type TestDatabase } from "../test-database.ts";

const base = new Date("2026-12-15T09:00:00Z");
const at = (milliseconds: number): Date => new Date(base.getTime() + milliseconds);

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

/** Ten tries whose newest is `newest` and whose tenth newest is `spanMs` older. */
function tenTries(newest: Date, spanMs: number): Date[] {
  const oldest = new Date(newest.getTime() - spanMs);
  return [newest, ...Array.from({ length: 9 }, () => oldest)];
}

describe("minutesPaused", () => {
  test("fewer than 10 tries is never a pause", () => {
    expect(triesAllowed).toBe(10);
    expect(pauseMs).toBe(15 * 60 * 1000);
    expect(minutesPaused(tenTries(base, 0).slice(0, 9), base)).toBe(0);
    expect(minutesPaused([], base)).toBe(0);
  });

  test("ten tries just under 15 minutes apart pause, exactly 15 minutes apart do not", () => {
    expect(minutesPaused(tenTries(base, pauseMs - 1), base)).toBe(15);
    expect(minutesPaused(tenTries(base, pauseMs), base)).toBe(0);
  });

  test("14:59 after the last is paused, 15:00 is not", () => {
    const tries = tenTries(base, 0);
    expect(minutesPaused(tries, at(pauseMs - 1000))).toBe(1);
    expect(minutesPaused(tries, at(pauseMs))).toBe(0);
  });

  test("minutes left are rounded up", () => {
    const tries = tenTries(base, 0);
    expect(minutesPaused(tries, base)).toBe(15);
    expect(minutesPaused(tries, at(pauseMs - 14 * 60 * 1000))).toBe(14);
    expect(minutesPaused(tries, at(pauseMs - 60 * 1000))).toBe(1);
    expect(minutesPaused(tries, at(pauseMs - 60 * 1000 + 1))).toBe(1);
    expect(minutesPaused(tries, at(pauseMs - 60 * 1000 - 1))).toBe(2);
  });

  test("never reports more than 15 minutes when a later try arrived during an earlier check", () => {
    const newer = new Date(base.getTime() + 150);
    const tries = [newer, ...Array.from({ length: 9 }, () => base)];
    expect(minutesPaused(tries, base)).toBe(15);
  });
});

describe("subjects", () => {
  test("sign-in and password change subjects are separate SHA-256 hashes", () => {
    const email = signInSubject("  Ada@Example.com ");
    expect(email).toEqual(createHash("sha256").update("sign_in:ada@example.com").digest());
    expect(email).toHaveLength(32);
    expect(email.toString("utf8")).not.toContain("ada");

    const change = changeSubject("account-123");
    expect(change).toEqual(createHash("sha256").update("change_password:account-123").digest());
    expect(change.equals(email)).toBe(false);
  });

  test("two spellings that ADR 0008 says are one email share a count, another email is untouched", async () => {
    const first = signInSubject("  Ada@Example.com ");
    const second = signInSubject("ADA@EXAMPLE.COM");
    const fullWidth = signInSubject("ａｄａ@example.com");
    expect(second.equals(first)).toBe(true);
    expect(fullWidth.equals(first)).toBe(true);

    for (let i = 0; i < triesAllowed; i += 1) {
      expect(await reserveTry(database.accounts, { subject: first, now: base })).toEqual({
        ok: true,
      });
    }
    expect(await reserveTry(database.accounts, { subject: second, now: base })).toEqual({
      ok: false,
      minutes: 15,
    });
    expect(
      await reserveTry(database.accounts, {
        subject: signInSubject("other@example.com"),
        now: base,
      }),
    ).toEqual({ ok: true });
  });
});

describe("reserveTry and pausedNow", () => {
  test("10 tries are checked, and the 11th is paused before its password is looked at", async () => {
    const subject = signInSubject("count@example.com");
    for (let i = 0; i < triesAllowed - 1; i += 1) {
      expect(await reserveTry(database.accounts, { subject, now: base })).toEqual({ ok: true });
    }
    expect(await pausedNow(database.accounts, { subject, now: base })).toBe(0);

    expect(await reserveTry(database.accounts, { subject, now: base })).toEqual({ ok: true });
    expect(await pausedNow(database.accounts, { subject, now: base })).toBe(15);

    expect(await reserveTry(database.accounts, { subject, now: base })).toEqual({
      ok: false,
      minutes: 15,
    });
    const stored = await real
      .as("owner")
      .selectFrom("failed_tries")
      .select("id")
      .where("subject", "=", subject)
      .execute();
    expect(stored).toHaveLength(10);
  });

  test("60 tries sent at the same moment get exactly 10 checks and 10 rows", async () => {
    const subject = signInSubject("burst@example.com");
    const answers = await Promise.all(
      Array.from({ length: 60 }, () => reserveTry(database.accounts, { subject, now: base })),
    );
    expect(answers.filter((answer) => answer.ok)).toHaveLength(10);
    expect(answers.filter((answer) => !answer.ok)).toHaveLength(50);
    for (const answer of answers) {
      if (!answer.ok) expect(answer.minutes).toBe(15);
    }
    const stored = await real
      .as("owner")
      .selectFrom("failed_tries")
      .select("id")
      .where("subject", "=", subject)
      .execute();
    expect(stored).toHaveLength(10);
  });

  test("a right password's forgetTries clears only the subjects named", async () => {
    const mine = signInSubject("forget-me@example.com");
    const theirs = signInSubject("keep-me@example.com");
    for (let i = 0; i < triesAllowed; i += 1) {
      await reserveTry(database.accounts, { subject: mine, now: base });
      await reserveTry(database.accounts, { subject: theirs, now: base });
    }
    expect(await pausedNow(database.accounts, { subject: mine, now: base })).toBe(15);

    await forgetTries(database.accounts, [mine]);
    expect(await pausedNow(database.accounts, { subject: mine, now: base })).toBe(0);
    expect(await pausedNow(database.accounts, { subject: theirs, now: base })).toBe(15);
  });

  test("old tries are deleted and fresh ones stay", async () => {
    const subject = signInSubject("old@example.com");
    await reserveTry(database.accounts, { subject, now: at(-61 * 60 * 1000) });
    await reserveTry(database.accounts, { subject, now: at(-59 * 60 * 1000) });

    await deleteOldTries(database.accounts, base);
    const stored = await real
      .as("owner")
      .selectFrom("failed_tries")
      .select("tried_at")
      .where("subject", "=", subject)
      .execute();
    expect(stored.map((row) => row.tried_at)).toEqual([at(-59 * 60 * 1000)]);
  });
});
