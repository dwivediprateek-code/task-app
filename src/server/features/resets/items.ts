import type { Kysely } from "kysely";
import type { ProductTables, ResetItemRow } from "../../db/tables.ts";

/** R-010: the items steps 4 and 5 fixed when they first opened, and each answer. */
export type ResetItem = {
  step: 4 | 5;
  position: number;
  taskId: string | null;
  projectId: string | null;
  answeredAt: Date | null;
};

function itemOf(row: ResetItemRow): ResetItem {
  return {
    step: row.step as 4 | 5,
    position: row.position,
    taskId: row.task_id,
    projectId: row.project_id,
    answeredAt: row.answered_at,
  };
}

export async function itemsOf(
  product: Kysely<ProductTables>,
  resetId: string,
  step: 4 | 5,
): Promise<ResetItem[]> {
  const rows = await product
    .selectFrom("reset_items")
    .selectAll()
    .where("reset_id", "=", resetId)
    .where("step", "=", step)
    .orderBy("position", "asc")
    .execute();
  return rows.map(itemOf);
}

/**
 * AC-006.4 to AC-006.7: once chosen, the list and its order stay for the whole reset. A repeat
 * finds the rows already there, so two devices can't choose two different lists.
 */
export async function chooseItems(
  product: Kysely<ProductTables>,
  accountId: string,
  resetId: string,
  step: 4 | 5,
  sources: readonly ({ taskId: string } | { projectId: string })[],
): Promise<void> {
  const existing = await product
    .selectFrom("reset_items")
    .select("position")
    .where("reset_id", "=", resetId)
    .where("step", "=", step)
    .limit(1)
    .executeTakeFirst();
  if (existing) return;
  if (sources.length === 0) return;
  await product
    .insertInto("reset_items")
    .values(
      sources.map((source, position) => ({
        account_id: accountId,
        reset_id: resetId,
        step,
        position,
        task_id: "taskId" in source ? source.taskId : null,
        project_id: "projectId" in source ? source.projectId : null,
        answered_at: null,
      })),
    )
    .onConflict((conflict) => conflict.columns(["reset_id", "step", "position"]).doNothing())
    .execute();
}

export async function hasItem(
  product: Kysely<ProductTables>,
  resetId: string,
  step: 4 | 5,
  itemId: string,
): Promise<boolean> {
  const row = await product
    .selectFrom("reset_items")
    .select("position")
    .where("reset_id", "=", resetId)
    .where("step", "=", step)
    .where((builder) =>
      builder.or([builder("task_id", "=", itemId), builder("project_id", "=", itemId)]),
    )
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

/** Answers one item. A repeat, or one no longer in its list, changes nothing. */
export async function answerItem(
  product: Kysely<ProductTables>,
  resetId: string,
  step: 4 | 5,
  itemId: string,
  now: Date,
): Promise<void> {
  await product
    .updateTable("reset_items")
    .set({ answered_at: now })
    .where("reset_id", "=", resetId)
    .where("step", "=", step)
    .where((builder) =>
      builder.or([builder("task_id", "=", itemId), builder("project_id", "=", itemId)]),
    )
    .where("answered_at", "is", null)
    .execute();
}
