import { createHash } from "node:crypto";
import { type Kysely, sql } from "kysely";
import type { AccountsTables } from "../../db/tables.ts";
import { emailKey } from "./email-key.ts";

export const triesAllowed = 10;
export const pauseMs = 15 * 60 * 1000;
const keepTriesMs = 60 * 60 * 1000;

const subject = (text: string) => createHash("sha256").update(text).digest();
export const signInSubject = (email: string) => subject(`sign_in:${emailKey(email)}`);
export const changeSubject = (accountId: string) => subject(`change_password:${accountId}`);

/** Newest first, 10 at most. The minutes left, rounded up, or 0 when not paused. */
export function minutesPaused(tries: readonly Date[], now: Date): number {
  if (tries.length < triesAllowed) return 0;
  const times = tries.map((time) => time.getTime()).sort((a, b) => b - a);
  const newest = times[0] ?? 0;
  const tenth = times[triesAllowed - 1] ?? 0;
  if (newest - tenth >= pauseMs) return 0;
  const left = newest + pauseMs - now.getTime();
  if (left <= 0) return 0;
  // A try from a later request may already be stored while an older one is still being checked.
  return Math.min(pauseMs / 60_000, Math.ceil(left / 60_000));
}

async function newestTries(db: Kysely<AccountsTables>, subject: Buffer): Promise<Date[]> {
  const rows = await db
    .selectFrom("failed_tries")
    .select("tried_at")
    .where("subject", "=", subject)
    .orderBy("tried_at", "desc")
    .limit(triesAllowed)
    .execute();
  return rows.map((row) => row.tried_at);
}

/**
 * R-001 and the design's "Count first, check after": the try is written down before its password
 * is checked, so guesses sent at the same moment can't get past the limit. Never check a password
 * inside this transaction.
 */
export async function reserveTry(
  accounts: Kysely<AccountsTables>,
  { subject, now }: { subject: Buffer; now: Date },
): Promise<{ ok: true } | { ok: false; minutes: number }> {
  return accounts.transaction().execute(async (transaction) => {
    await sql`select pg_advisory_xact_lock(hashtextextended(${subject.toString("hex")}, 7))`.execute(
      transaction,
    );
    const minutes = minutesPaused(await newestTries(transaction, subject), now);
    if (minutes > 0) return { ok: false, minutes };
    await transaction.insertInto("failed_tries").values({ subject, tried_at: now }).execute();
    return { ok: true };
  });
}

/** Reads the minutes without writing. Ask after a wrong password, so the 10th answer says so. */
export async function pausedNow(
  accounts: Kysely<AccountsTables>,
  { subject, now }: { subject: Buffer; now: Date },
): Promise<number> {
  return minutesPaused(await newestTries(accounts, subject), now);
}

export async function forgetTries(
  db: Kysely<AccountsTables>,
  subjects: readonly Buffer[],
): Promise<void> {
  if (subjects.length === 0) return;
  await db
    .deleteFrom("failed_tries")
    .where("subject", "in", [...subjects])
    .execute();
}

/** Old tries are already too old to pause anything; this only tidies the table. */
export async function deleteOldTries(db: Kysely<AccountsTables>, now: Date): Promise<void> {
  await db
    .deleteFrom("failed_tries")
    .where("tried_at", "<", new Date(now.getTime() - keepTriesMs))
    .execute();
}
