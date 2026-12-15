import { createHash, randomBytes } from "node:crypto";
import type { Kysely } from "kysely";
import {
  passwordLength,
  passwordMaximum,
  passwordMinimum,
} from "../../../shared/account-details.ts";
import type { AccountsTables, Tables } from "../../db/tables.ts";
import { emailKey } from "./email-key.ts";
import type { PasswordHasher } from "./passwords.ts";
import { startSession } from "./sessions.ts";
import { setPassword } from "./set-password.ts";
import { changeSubject, forgetTries, signInSubject } from "./tries.ts";

const linkLifetimeMs = 60 * 60 * 1000;

function secretHash(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

export type MadePasswordLink =
  | { ok: true; email: string; secret: string; expiresAt: Date }
  | { ok: false; code: "no_account" };

export type CheckedPasswordLink = { ok: true; email: string } | { ok: false; code: "link_ended" };

export type UsePasswordLinkResult =
  | { ok: true; account: { id: string; email: string }; token: string }
  | { ok: false; code: "invalid"; fields: { newPassword: "too_short" | "too_long" } }
  | { ok: false; code: "link_ended" };

/**
 * AC-007.4: only the owner role may make a link. A newer link replaces any earlier one for the
 * account; nothing else changes.
 */
export async function makePasswordLink(
  owner: Kysely<Tables>,
  { email, now }: { email: string; now: Date },
): Promise<MadePasswordLink> {
  return owner.transaction().execute(async (transaction) => {
    const account = await transaction
      .selectFrom("accounts")
      .select(["id", "email"])
      .where("email_key", "=", emailKey(email))
      .forUpdate()
      .executeTakeFirst();
    if (!account) return { ok: false as const, code: "no_account" as const };

    const secret = randomBytes(32).toString("base64url");
    const hash = secretHash(secret);
    const expiresAt = new Date(now.getTime() + linkLifetimeMs);
    await transaction
      .insertInto("password_links")
      .values({ account_id: account.id, secret_hash: hash, expires_at: expiresAt })
      .onConflict((conflict) =>
        conflict.column("account_id").doUpdateSet({ secret_hash: hash, expires_at: expiresAt }),
      )
      .execute();
    return { ok: true as const, email: account.email, secret, expiresAt };
  });
}

/** Links at or past their expiry are already dead; this only tidies the table. */
export async function deleteExpiredLinks(db: Kysely<AccountsTables>, now: Date): Promise<void> {
  await db.deleteFrom("password_links").where("expires_at", "<=", now).execute();
}

/** Answers the account's email or link_ended. Never changes anything. */
export async function checkPasswordLink(
  accounts: Kysely<AccountsTables>,
  { secret, now }: { secret: string; now: Date },
): Promise<CheckedPasswordLink> {
  const link = await accounts
    .selectFrom("password_links")
    .select("account_id")
    .where("secret_hash", "=", secretHash(secret))
    .where("expires_at", ">", now)
    .executeTakeFirst();
  if (!link) return { ok: false, code: "link_ended" };
  const account = await accounts
    .selectFrom("accounts")
    .select("email")
    .where("id", "=", link.account_id)
    .executeTakeFirst();
  if (!account) return { ok: false, code: "link_ended" };
  return { ok: true, email: account.email };
}

/**
 * AC-007.5 and AC-007.6: set the password, end every earlier session, end both pauses for the
 * account, and sign this browser in. The account row lock decides between two uses at once.
 */
export async function usePasswordLink({
  accounts,
  hasher,
  passwordCost,
  now,
  secret,
  newPassword,
  oldToken,
}: {
  accounts: Kysely<AccountsTables>;
  hasher: PasswordHasher;
  passwordCost: number;
  now: Date;
  secret: string;
  newPassword: string;
  oldToken?: string;
}): Promise<UsePasswordLinkResult> {
  // A dead link never costs password work.
  const checked = await checkPasswordLink(accounts, { secret, now });
  if (!checked.ok) return { ok: false, code: "link_ended" };

  // Choosing a password of the wrong length doesn't use the link up.
  const length = passwordLength(newPassword);
  if (length < passwordMinimum || length > passwordMaximum) {
    return {
      ok: false,
      code: "invalid",
      fields: { newPassword: length < passwordMinimum ? "too_short" : "too_long" },
    };
  }

  const passwordHash = await hasher.hash(newPassword, passwordCost);
  const hash = secretHash(secret);

  return accounts.transaction().execute(async (transaction) => {
    const link = await transaction
      .selectFrom("password_links")
      .select(["account_id", "expires_at"])
      .where("secret_hash", "=", hash)
      .executeTakeFirst();
    if (!link) return { ok: false as const, code: "link_ended" as const };

    // Always lock the account's row before touching its link, sessions or tries.
    const account = await transaction
      .selectFrom("accounts")
      .select(["id", "email"])
      .where("id", "=", link.account_id)
      .forUpdate()
      .executeTakeFirst();
    if (!account) return { ok: false as const, code: "link_ended" as const };

    const used = await transaction
      .deleteFrom("password_links")
      .where("account_id", "=", link.account_id)
      .where("secret_hash", "=", hash)
      .where("expires_at", ">", now)
      .returning("account_id")
      .executeTakeFirst();
    if (!used) return { ok: false as const, code: "link_ended" as const };

    await setPassword(transaction, { accountId: account.id, passwordHash, now });
    await forgetTries(transaction, [signInSubject(account.email), changeSubject(account.id)]);
    const { token } = await startSession(transaction, {
      accountId: account.id,
      now,
      ...(oldToken ? { oldToken } : {}),
    });
    return {
      ok: true as const,
      account: { id: account.id, email: account.email },
      token,
    };
  });
}
