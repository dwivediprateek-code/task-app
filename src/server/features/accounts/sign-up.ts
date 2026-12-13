import { randomUUID } from "node:crypto";
import { type Kysely, sql } from "kysely";
import {
  isAcceptablePassword,
  isWellFormedEmail,
  passwordLength,
  passwordMinimum,
} from "../../../shared/account-details.ts";
import { isUniqueViolation } from "../../db/errors.ts";
import type { AccountsTables } from "../../db/tables.ts";
import { addDefaultPlaces } from "../places/index.ts";
import { emailKey } from "./email-key.ts";
import type { PasswordHasher } from "./passwords.ts";
import { startSession } from "./sessions.ts";
import { acceptedTimeZone } from "./time-zone.ts";

export type SignUpFields = { email?: "invalid"; password?: "too_short" | "too_long" };

export type SignUpResult =
  | { ok: true; account: { id: string; email: string }; token: string }
  | { ok: false; code: "email_used" }
  | { ok: false; code: "invalid"; fields: SignUpFields };

/** AC-001.1: the account, its five places and its first session are saved together or not at all. */
export async function signUp({
  accounts,
  hasher,
  passwordCost,
  now,
  email,
  password,
  timeZone,
  oldToken,
}: {
  accounts: Kysely<AccountsTables>;
  hasher: PasswordHasher;
  passwordCost: number;
  now: Date;
  email: string;
  password: string;
  timeZone: unknown;
  oldToken?: string;
}): Promise<SignUpResult> {
  const fields: SignUpFields = {};
  if (!isWellFormedEmail(email)) fields.email = "invalid";
  if (!isAcceptablePassword(password)) {
    fields.password = passwordLength(password) < passwordMinimum ? "too_short" : "too_long";
  }
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  // Hashing is slow on purpose, so it happens before the short transaction, not inside it.
  const passwordHash = await hasher.hash(password, passwordCost);
  const id = randomUUID();
  const shownEmail = email.trim();

  try {
    const { token } = await accounts.transaction().execute(async (transaction) => {
      await transaction
        .insertInto("accounts")
        .values({
          id,
          email: shownEmail,
          email_key: emailKey(email),
          password_hash: passwordHash,
          time_zone: acceptedTimeZone(timeZone),
          created_at: now,
          updated_at: now,
        })
        .execute();
      // The database only lets the accounts role add places for the account named here.
      await sql`select set_config('app.account_id', ${id}, true)`.execute(transaction);
      await addDefaultPlaces(transaction, id, now);
      return startSession(transaction, {
        accountId: id,
        now,
        ...(oldToken ? { oldToken } : {}),
      });
    });
    return { ok: true, account: { id, email: shownEmail }, token };
  } catch (error) {
    // PostgreSQL names the unique constraint on email_key "accounts_email_key_key".
    if (isUniqueViolation(error, "accounts_email_key_key"))
      return { ok: false, code: "email_used" };
    throw error;
  }
}
