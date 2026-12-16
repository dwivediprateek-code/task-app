import type { Kysely } from "kysely";
import {
  passwordLength,
  passwordMaximum,
  passwordMinimum,
} from "../../../shared/account-details.ts";
import type { AccountsTables } from "../../db/tables.ts";
import type { PasswordHasher } from "./passwords.ts";
import { sessionIsFor } from "./sessions.ts";
import { setPassword } from "./set-password.ts";
import { changeSubject, forgetTries, pausedNow, reserveTry } from "./tries.ts";

export type ChangePasswordResult =
  | { ok: true }
  | { ok: false; code: "invalid"; fields: { newPassword: "too_short" | "too_long" } }
  | { ok: false; code: "wrong_password" }
  | { ok: false; code: "signed_out" }
  | { ok: false; code: "paused"; minutes: number };

/** AC-007.1 and AC-007.2: change the password and keep this browser's session. */
export async function changePassword({
  accounts,
  hasher,
  passwordCost,
  now,
  accountId,
  oldToken,
  currentPassword,
  newPassword,
}: {
  accounts: Kysely<AccountsTables>;
  hasher: PasswordHasher;
  passwordCost: number;
  now: Date;
  accountId: string;
  oldToken: string;
  currentPassword: string;
  newPassword: string;
}): Promise<ChangePasswordResult> {
  // AC-007.2: the length is checked first, so a wrong length is never a try at the current one.
  const length = passwordLength(newPassword);
  if (length < passwordMinimum || length > passwordMaximum) {
    return {
      ok: false,
      code: "invalid",
      fields: { newPassword: length < passwordMinimum ? "too_short" : "too_long" },
    };
  }

  const subject = changeSubject(accountId);
  const reserved = await reserveTry(accounts, { subject, now });
  if (!reserved.ok) return { ok: false, code: "paused", minutes: reserved.minutes };

  const account = await accounts
    .selectFrom("accounts")
    .select(["id", "password_hash"])
    .where("id", "=", accountId)
    .executeTakeFirst();
  if (!account) return { ok: false, code: "signed_out" };

  if (!(await hasher.verify(currentPassword, account.password_hash))) {
    const minutes = await pausedNow(accounts, { subject, now });
    if (minutes > 0) return { ok: false, code: "paused", minutes };
    return { ok: false, code: "wrong_password" };
  }

  // Make the new hash before the transaction, because it is slow on purpose.
  const passwordHash = await hasher.hash(newPassword, passwordCost);

  const outcome = await accounts.transaction().execute(async (transaction) => {
    const row = await transaction
      .selectFrom("accounts")
      .select(["id", "password_hash"])
      .where("id", "=", accountId)
      .forUpdate()
      .executeTakeFirst();
    if (!row) return "signed_out" as const;
    if (!(await sessionIsFor(transaction, { token: oldToken, accountId }))) {
      return "signed_out" as const;
    }
    if (row.password_hash !== account.password_hash) return "wrong_password" as const;

    await setPassword(transaction, { accountId, passwordHash, now, keepToken: oldToken });
    await forgetTries(transaction, [subject]);
    return "ok" as const;
  });

  if (outcome !== "ok") return { ok: false, code: outcome };
  return { ok: true };
}
