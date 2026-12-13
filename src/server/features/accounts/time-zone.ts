import type { Kysely } from "kysely";
import type { AccountsTables } from "../../db/tables.ts";

/**
 * R-009: the account's time zone is a name the server knows, never a number of hours.
 * Node accepts "+05:30" and older names such as "Asia/Calcutta", so only the sign needs checking.
 */
export function acceptedTimeZone(timeZone: unknown): string {
  if (typeof timeZone !== "string" || timeZone.startsWith("+") || timeZone.startsWith("-")) {
    return "UTC";
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

/** The account's time zone, for the days handed over and the Done and Trash cut-offs. */
export async function accountTimeZone(
  accounts: Kysely<AccountsTables>,
  accountId: string,
): Promise<string> {
  const row = await accounts
    .selectFrom("accounts")
    .select("time_zone")
    .where("id", "=", accountId)
    .executeTakeFirst();
  return row?.time_zone ?? "UTC";
}
