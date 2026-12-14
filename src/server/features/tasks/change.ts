import type { Kysely } from "kysely";
import type { ProductTables, TaskRow } from "../../db/tables.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { isTaskId } from "./task-id.ts";

/** Every change of state carries a UUIDv7 made on the device (design, "A change of state"). */
export function isChangeId(value: unknown): value is string {
  return isTaskId(value);
}

/**
 * The account's turn is taken, then the row is locked before it is read, so two changes at the
 * same moment still take turns.
 */
export async function lockTask(
  product: Kysely<ProductTables>,
  id: string,
): Promise<TaskRow | null> {
  await takeTurn(product);
  const task = await product
    .selectFrom("tasks")
    .selectAll()
    .where("id", "=", id)
    .forUpdate()
    .executeTakeFirst();
  return task ?? null;
}

/**
 * Later features that change a task use this too, so they always set a new change ID and clear the
 * copy kept for undo (design, "Later features").
 */
export function recordChange(changeId: string, now: Date) {
  return { last_change_id: changeId, updated_at: now };
}
