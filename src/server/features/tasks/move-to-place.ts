import type { Kysely } from "kysely";
import type { ProductTables } from "../../db/tables.ts";

/** AC-009.5: count tasks at a place across every state (ready, later, done, trashed). */
export async function countTasksAtPlace(
  product: Kysely<ProductTables>,
  placeId: string,
): Promise<number> {
  const row = await product
    .selectFrom("tasks")
    .select((eb) => eb.fn.countAll<string>().as("count"))
    .where("place_id", "=", placeId)
    .executeTakeFirstOrThrow();
  return Number(row.count);
}

/** AC-009.5: move every task at `fromId` to `toId`, changing only `place_id` and `updated_at`. */
export async function moveTasksToPlace(
  product: Kysely<ProductTables>,
  fromId: string,
  toId: string,
  now: Date,
): Promise<number> {
  const result = await product
    .updateTable("tasks")
    .set({ place_id: toId, updated_at: now })
    .where("place_id", "=", fromId)
    .executeTakeFirst();
  return Number(result.numUpdatedRows);
}
