import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Kysely } from "kysely";
import type { AccountsTables } from "../../db/tables.ts";

export const sessionLifetimeMs = 30 * 24 * 60 * 60 * 1000;
/** 30 days, for the cookie's `Max-Age` in seconds. */
export const sessionCookieSeconds = 30 * 24 * 60 * 60;
const noteUseAfterMs = 60 * 60 * 1000;

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The database keeps only this, so a copy of it can't sign anyone in. */
function tokenHash(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

/** Starts a session, and ends the one this browser already had, in the same transaction (AC-001.2). */
export async function startSession(
  db: Kysely<AccountsTables>,
  { accountId, now, oldToken }: { accountId: string; now: Date; oldToken?: string },
): Promise<{ token: string }> {
  const token = newSessionToken();
  if (oldToken) await endSession(db, oldToken);
  await db
    .insertInto("sessions")
    .values({
      id: randomUUID(),
      account_id: accountId,
      token_hash: tokenHash(token),
      last_used_at: now,
      created_at: now,
    })
    .execute();
  return { token };
}

export async function endSession(db: Kysely<AccountsTables>, token: string): Promise<void> {
  await db.deleteFrom("sessions").where("token_hash", "=", tokenHash(token)).execute();
}

/** Ends every session of the account except the one this browser is keeping (AC-007.1). */
export async function endOtherSessions(
  db: Kysely<AccountsTables>,
  { accountId, keepToken }: { accountId: string; keepToken?: string },
): Promise<void> {
  let query = db.deleteFrom("sessions").where("account_id", "=", accountId);
  if (keepToken) query = query.where("token_hash", "!=", tokenHash(keepToken));
  await query.execute();
}

/** Whether this browser's session is still there for this account (AC-007.2). */
export async function sessionIsFor(
  db: Kysely<AccountsTables>,
  { token, accountId }: { token: string; accountId: string },
): Promise<boolean> {
  const session = await db
    .selectFrom("sessions")
    .select("id")
    .where("token_hash", "=", tokenHash(token))
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  return !!session;
}

export type UsedSession = { accountId: string; renewed: boolean };

/**
 * AC-001.3: valid while last used under 30 days ago. Use is noted at most once an hour, so a
 * session can end up to an hour early and never late; `renewed` says to send the cookie again.
 */
export async function readSession(
  db: Kysely<AccountsTables>,
  { token, now }: { token: string; now: Date },
): Promise<UsedSession | null> {
  const session = await db
    .selectFrom("sessions")
    .select(["id", "account_id", "last_used_at"])
    .where("token_hash", "=", tokenHash(token))
    .executeTakeFirst();
  if (!session) return null;

  const unusedFor = now.getTime() - session.last_used_at.getTime();
  if (unusedFor >= sessionLifetimeMs) return null;

  const renewed = unusedFor > noteUseAfterMs;
  if (renewed) {
    await db
      .updateTable("sessions")
      .set({ last_used_at: now })
      .where("id", "=", session.id)
      .execute();
  }
  return { accountId: session.account_id, renewed };
}

/** Old sessions are already invalid; this only tidies the table (AC-001.3). */
export async function deleteExpiredSessions(db: Kysely<AccountsTables>, now: Date): Promise<void> {
  await db
    .deleteFrom("sessions")
    .where("last_used_at", "<", new Date(now.getTime() - sessionLifetimeMs))
    .execute();
}
