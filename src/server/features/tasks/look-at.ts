import type { Kysely } from "kysely";
import type { ProductTables } from "../../db/tables.ts";

/** AC-006.7: keeping a Later task counts as looking at it. One that left Later stays as it is. */
export async function lookAtLaterTask(
  product: Kysely<ProductTables>,
  id: string,
  now: Date,
): Promise<void> {
  await product
    .updateTable("tasks")
    .set({ last_looked_at: now })
    .where("id", "=", id)
    .where("state", "=", "later")
    .execute();
}
