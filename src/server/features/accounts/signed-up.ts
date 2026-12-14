import type { Kysely } from "kysely";
import { localDay } from "../../../shared/day.ts";
import type { AccountsTables } from "../../db/tables.ts";

/**
 * AC-006.9: the day the account signed up, in the account's own time zone. The reminder line first
 * shows on the first reset day after it, never on that day itself.
 */
export async function signedUpAt(
  accounts: Kysely<AccountsTables>,
  accountId: string,
): Promise<string> {
  const row = await accounts
    .selectFrom("accounts")
    .select(["created_at", "time_zone"])
    .where("id", "=", accountId)
    .executeTakeFirst();
  if (!row) return "2100-01-01";
  return localDay(row.created_at.toISOString(), row.time_zone);
}
