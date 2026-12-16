import type { Kysely } from "kysely";
import { compareDays } from "../../../shared/day.ts";
import { planResetDayChange, type ResetDayChange } from "../../../shared/reset-weeks.ts";
import type { ProductTables } from "../../db/tables.ts";
import { takeTurn } from "../../db/take-turn.ts";

/** R-010: the account's reset day changes, oldest first. Empty means every week starts on Sunday. */
export async function resetSchedule(product: Kysely<ProductTables>): Promise<ResetDayChange[]> {
  const rows = await product
    .selectFrom("reset_day_changes")
    .select(["starts_on", "day", "stretched_from"])
    .orderBy("starts_on", "asc")
    .execute();
  return rows.map((row) => ({
    startsOn: row.starts_on,
    day: row.day,
    stretchedFrom: row.stretched_from,
  }));
}

/**
 * AC-009.10: schedule, replace or cancel a reset day change starting after `today`.
 * Takes the account's turn so concurrent writes cannot leave two pending changes.
 */
export async function changeResetDay(
  product: Kysely<ProductTables>,
  accountId: string,
  today: string,
  day: number,
  now: Date,
): Promise<ResetDayChange[]> {
  await takeTurn(product);
  const current = await resetSchedule(product);
  const next = planResetDayChange(today, current, day);

  const currentPending = current.filter((entry) => compareDays(entry.startsOn, today) > 0);
  const nextPending = next.filter((entry) => compareDays(entry.startsOn, today) > 0);
  const unchanged =
    currentPending.length === nextPending.length &&
    currentPending.every(
      (entry, index) =>
        entry.startsOn === nextPending[index]?.startsOn &&
        entry.day === nextPending[index]?.day &&
        entry.stretchedFrom === nextPending[index]?.stretchedFrom,
    );
  if (unchanged) return current;

  await product.deleteFrom("reset_day_changes").where("starts_on", ">", today).execute();
  for (const entry of nextPending) {
    await product
      .insertInto("reset_day_changes")
      .values({
        account_id: accountId,
        starts_on: entry.startsOn,
        day: entry.day,
        stretched_from: entry.stretchedFrom,
        created_at: now,
      })
      .execute();
  }
  return next;
}
