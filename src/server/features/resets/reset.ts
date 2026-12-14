import type { Kysely } from "kysely";
import type { StepResult } from "../../../shared/reset-steps.ts";
import type { ProductTables, ResetRow } from "../../db/tables.ts";

/** R-010: one reset's progress. Its results are the whole of it; the week is only set at the end. */
export type Reset = {
  id: string;
  startedAt: Date;
  results: StepResult[];
  finishedAt: Date | null;
  weekStartsOn: string | null;
};

const sevenDays = 7 * 24 * 60 * 60 * 1000;

export function resetOf(row: ResetRow): Reset {
  return {
    id: row.id,
    startedAt: row.started_at,
    results: row.results as StepResult[],
    finishedAt: row.finished_at,
    weekStartsOn: row.week_starts_on,
  };
}

/** AC-006.1: one started less than 7 days ago, so it can be carried on. An older one is left alone. */
export async function unfinishedReset(
  product: Kysely<ProductTables>,
  now: Date,
): Promise<Reset | null> {
  const row = await product
    .selectFrom("resets")
    .selectAll()
    .where("finished_at", "is", null)
    .where("started_at", ">", new Date(now.getTime() - sevenDays))
    .orderBy("started_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return row ? resetOf(row) : null;
}

export async function resetById(product: Kysely<ProductTables>, id: string): Promise<Reset | null> {
  const row = await product
    .selectFrom("resets")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? resetOf(row) : null;
}

/** The latest one that ended, counted or not. The screen decides whether to show its ending. */
export async function latestEnded(product: Kysely<ProductTables>): Promise<Reset | null> {
  const row = await product
    .selectFrom("resets")
    .selectAll()
    .where("finished_at", "is not", null)
    .orderBy("finished_at", "desc")
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();
  return row ? resetOf(row) : null;
}

export async function startReset(
  product: Kysely<ProductTables>,
  accountId: string,
  id: string,
  now: Date,
): Promise<void> {
  await product
    .insertInto("resets")
    .values({
      id,
      account_id: accountId,
      started_at: now,
      results: ["to_do", "to_do", "to_do", "to_do", "to_do"],
      finished_at: null,
      week_starts_on: null,
    })
    .onConflict((conflict) => conflict.column("id").doNothing())
    .execute();
}

/** Saves all five results together, so two devices can never see half a step. */
export async function saveResults(
  product: Kysely<ProductTables>,
  id: string,
  results: readonly StepResult[],
): Promise<void> {
  await product
    .updateTable("resets")
    .set({ results: [...results] })
    .where("id", "=", id)
    .execute();
}

/** AC-006.8: the reset counts for the week it ended in, in the account's time zone. */
export async function finishReset(
  product: Kysely<ProductTables>,
  id: string,
  now: Date,
  weekStartsOn: string | null,
): Promise<void> {
  await product
    .updateTable("resets")
    .set({ finished_at: now, week_starts_on: weekStartsOn })
    .where("id", "=", id)
    .execute();
}

/** AC-006.8 and AC-006.9: whether a reset has counted for this week. */
export async function countedWeek(
  product: Kysely<ProductTables>,
  weekStartsOn: string,
): Promise<boolean> {
  const row = await product
    .selectFrom("resets")
    .select("id")
    .where("week_starts_on", "=", weekStartsOn)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

/** The same, leaving one reset out: the finish screen says if the week already counted before it. */
export async function countedWeekByOther(
  product: Kysely<ProductTables>,
  weekStartsOn: string,
  id: string,
): Promise<boolean> {
  const row = await product
    .selectFrom("resets")
    .select("id")
    .where("week_starts_on", "=", weekStartsOn)
    .where("id", "!=", id)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

/** AC-006.10: the counted weeks in a range, for the success measure. */
export async function countedWeeksBetween(
  product: Kysely<ProductTables>,
  from: string,
  to: string,
): Promise<string[]> {
  const rows = await product
    .selectFrom("resets")
    .select("week_starts_on")
    .distinct()
    .where("week_starts_on", "is not", null)
    .where("week_starts_on", ">=", from)
    .where("week_starts_on", "<=", to)
    .execute();
  return rows.flatMap((row) => (row.week_starts_on === null ? [] : [row.week_starts_on]));
}

export type ResetSettings = {
  firstWeekStartsOn: string | null;
  dismissedWeekStartsOn: string | null;
};

export async function resetSettings(product: Kysely<ProductTables>): Promise<ResetSettings> {
  const row = await product.selectFrom("reset_settings").selectAll().executeTakeFirst();
  return {
    firstWeekStartsOn: row?.first_week_starts_on ?? null,
    dismissedWeekStartsOn: row?.dismissed_week_starts_on ?? null,
  };
}

/** AC-006.9: hides the line for this reset week, on every device. */
export async function dismissLine(
  product: Kysely<ProductTables>,
  accountId: string,
  weekStartsOn: string,
): Promise<void> {
  await product
    .insertInto("reset_settings")
    .values({
      account_id: accountId,
      first_week_starts_on: null,
      dismissed_week_starts_on: weekStartsOn,
    })
    .onConflict((conflict) =>
      conflict.column("account_id").doUpdateSet({ dismissed_week_starts_on: weekStartsOn }),
    )
    .execute();
}
