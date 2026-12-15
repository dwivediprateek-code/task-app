import type { Kysely } from "kysely";
import type { Tables } from "../../db/tables.ts";
import { emailKey } from "./email-key.ts";
import { changeSubject, signInSubject } from "./tries.ts";

export type RemovedAccount = { ok: true } | { ok: false; code: "no_account" };

/** Finds the account the remove command is about to name and ask for. */
export async function accountForRemoval(
  owner: Kysely<Tables>,
  email: string,
): Promise<{ id: string; email: string; emailKey: string } | null> {
  const account = await owner
    .selectFrom("accounts")
    .select(["id", "email", "email_key"])
    .where("email_key", "=", emailKey(email))
    .executeTakeFirst();
  if (!account) return null;
  return { id: account.id, email: account.email, emailKey: account.email_key };
}

/**
 * AC-007.8: removes the account and everything tied to it, then both kinds of tries, only if an
 * account was actually deleted. The account row goes first; its links cascade; all or nothing.
 */
export async function removeAccount(
  owner: Kysely<Tables>,
  { accountId, emailKey: key }: { accountId: string; emailKey: string },
): Promise<RemovedAccount> {
  return owner.transaction().execute(async (transaction) => {
    const deleted = await transaction
      .deleteFrom("accounts")
      .where("id", "=", accountId)
      .where("email_key", "=", key)
      .returning(["id", "email"])
      .executeTakeFirst();
    if (!deleted) return { ok: false as const, code: "no_account" as const };
    await transaction
      .deleteFrom("failed_tries")
      .where("subject", "in", [signInSubject(deleted.email), changeSubject(accountId)])
      .execute();
    return { ok: true as const };
  });
}
