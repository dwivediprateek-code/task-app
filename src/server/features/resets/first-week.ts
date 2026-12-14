import { type Kysely, sql } from "kysely";
import { resetDay, weekStart } from "../../../shared/reset-weeks.ts";
import type { ProductTables } from "../../db/tables.ts";

/**
 * AC-006.10: the first week someone sorted a loose end in, remembered once, even if that task is
 * later deleted for good. Called in the same transaction as the card, so the week and the sort are
 * saved together or not at all.
 */
export async function recordFirstWeek(
  product: Kysely<ProductTables>,
  accountId: string,
  today: string,
): Promise<void> {
  await product
    .insertInto("reset_settings")
    .values({
      account_id: accountId,
      first_week_starts_on: weekStart(today, resetDay),
      dismissed_week_starts_on: null,
    })
    .onConflict((conflict) =>
      conflict.column("account_id").doUpdateSet({
        // Never move it: the first week is the earliest one that was sorted in.
        first_week_starts_on: sql<
          string | null
        >`coalesce(reset_settings.first_week_starts_on, excluded.first_week_starts_on)`,
      }),
    )
    .execute();
}
