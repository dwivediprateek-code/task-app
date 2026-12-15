import type { Kysely } from "kysely";
import type { AccountsTables } from "../../db/tables.ts";
import { endOtherSessions } from "./sessions.ts";

/**
 * Both ways of setting a new password share this. Runs inside a transaction already holding the
 * account's row for update: saves the hash, ends every session except the one told to keep, and
 * cancels any reset link (AC-007.1, AC-007.5).
 */
export async function setPassword(
  transaction: Kysely<AccountsTables>,
  {
    accountId,
    passwordHash,
    now,
    keepToken,
  }: { accountId: string; passwordHash: string; now: Date; keepToken?: string },
): Promise<void> {
  await transaction
    .updateTable("accounts")
    .set({ password_hash: passwordHash, updated_at: now })
    .where("id", "=", accountId)
    .execute();
  await endOtherSessions(transaction, {
    accountId,
    ...(keepToken ? { keepToken } : {}),
  });
  await transaction.deleteFrom("password_links").where("account_id", "=", accountId).execute();
}
