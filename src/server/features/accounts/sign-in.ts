import type { Kysely } from "kysely";
import { isWellFormedEmail } from "../../../shared/account-details.ts";
import type { AccountsTables } from "../../db/tables.ts";
import { emailKey } from "./email-key.ts";
import type { PasswordHasher } from "./passwords.ts";
import { startSession } from "./sessions.ts";
import { forgetTries, pausedNow, reserveTry, signInSubject } from "./tries.ts";

export type SignInResult =
  | { ok: true; account: { id: string; email: string }; token: string }
  | { ok: false; code: "wrong_details" }
  | { ok: false; code: "paused"; minutes: number };

/**
 * AC-001.2: a wrong email and a wrong password give the same answer after the same password
 * work. The fake hash stands in for an account that doesn't exist.
 */
export async function signIn({
  accounts,
  hasher,
  now,
  email,
  password,
  unknownEmailHash,
  oldToken,
}: {
  accounts: Kysely<AccountsTables>;
  hasher: PasswordHasher;
  now: Date;
  email: string;
  password: string;
  unknownEmailHash: string;
  oldToken?: string;
}): Promise<SignInResult> {
  // AC-007.3: a badly formed email can't have an account, so it is never counted.
  if (!isWellFormedEmail(email)) {
    await hasher.verify(password, unknownEmailHash);
    return { ok: false, code: "wrong_details" };
  }

  const subject = signInSubject(email);
  const reserved = await reserveTry(accounts, { subject, now });
  if (!reserved.ok) return { ok: false, code: "paused", minutes: reserved.minutes };

  const account = await accounts
    .selectFrom("accounts")
    .select(["id", "email", "password_hash"])
    .where("email_key", "=", emailKey(email))
    .executeTakeFirst();

  let passwordRight = false;
  if (account) {
    passwordRight = await hasher.verify(password, account.password_hash);
  } else {
    await hasher.verify(password, unknownEmailHash);
  }

  if (!account || !passwordRight) {
    const minutes = await pausedNow(accounts, { subject, now });
    if (minutes > 0) return { ok: false, code: "paused", minutes };
    return { ok: false, code: "wrong_details" };
  }

  // AC-007.1: a change or removal that got there first wins. The row is locked before the session
  // starts, and the hash is checked again, so an old password never leaves a session behind.
  const session = await accounts.transaction().execute(async (transaction) => {
    const row = await transaction
      .selectFrom("accounts")
      .select(["id", "email", "password_hash"])
      .where("id", "=", account.id)
      .forShare()
      .executeTakeFirst();
    if (!row || row.password_hash !== account.password_hash) return null;
    await forgetTries(transaction, [subject]);
    return startSession(transaction, {
      accountId: row.id,
      now,
      ...(oldToken ? { oldToken } : {}),
    });
  });
  if (!session) {
    // A try that lost to a password change or a removal is still this email's 10th failed try.
    const minutes = await pausedNow(accounts, { subject, now });
    if (minutes > 0) return { ok: false, code: "paused", minutes };
    return { ok: false, code: "wrong_details" };
  }
  return { ok: true, account: { id: account.id, email: account.email }, token: session.token };
}
