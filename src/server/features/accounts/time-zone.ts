import type { Kysely } from "kysely";
import type { AccountsTables } from "../../db/tables.ts";

/**
 * R-009: the account's time zone is a name the server knows, never a number of hours.
 * Node accepts "+05:30" and older names such as "Asia/Calcutta", so only the sign needs checking.
 */
export function isKnownTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== "string" || timeZone.length === 0) return false;
  if (timeZone.startsWith("+") || timeZone.startsWith("-")) return false;
  if (timeZone.trim() !== timeZone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** At sign-up, an unrecognised browser time zone falls back to UTC. */
export function acceptedTimeZone(timeZone: unknown): string {
  return isKnownTimeZone(timeZone) ? timeZone : "UTC";
}

/** AC-009.9: changing the zone in Settings never falls back; an unknown zone is refused. */
export async function changeTimeZone(
  accounts: Kysely<AccountsTables>,
  accountId: string,
  timeZone: unknown,
  now: Date,
): Promise<{ ok: true; timeZone: string } | { ok: false; code: "unknown_time_zone" }> {
  if (!isKnownTimeZone(timeZone)) return { ok: false, code: "unknown_time_zone" };
  await accounts
    .updateTable("accounts")
    .set({ time_zone: timeZone, updated_at: now })
    .where("id", "=", accountId)
    .execute();
  return { ok: true, timeZone };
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
