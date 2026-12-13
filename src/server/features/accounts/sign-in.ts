import type { Kysely } from "kysely";
import type { AccountsTables } from "../../db/tables.ts";
import { emailKey } from "./email-key.ts";
import type { PasswordHasher } from "./passwords.ts";
import { startSession } from "./sessions.ts";

export type SignInResult =
  | { ok: true; account: { id: string; email: string }; token: string }
  | { ok: false; code: "wrong_details" };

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
  const account = await accounts
    .selectFrom("accounts")
    .select(["id", "email", "password_hash"])
    .where("email_key", "=", emailKey(email))
    .executeTakeFirst();

  if (!account) {
    await hasher.verify(password, unknownEmailHash);
    return { ok: false, code: "wrong_details" };
  }
  if (!(await hasher.verify(password, account.password_hash))) {
    return { ok: false, code: "wrong_details" };
  }

  // Signing in ends any session this browser already had, in one transaction with the new one.
  const { token } = await accounts.transaction().execute((transaction) =>
    startSession(transaction, {
      accountId: account.id,
      now,
      ...(oldToken ? { oldToken } : {}),
    }),
  );
  return { ok: true, account: { id: account.id, email: account.email }, token };
}
