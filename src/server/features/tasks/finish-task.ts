import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { lockTask, recordChange } from "./change.ts";

export type FinishResult =
  | { ok: true; task: { id: string } }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" };

/**
 * AC-002.9: ticking is one change. It keeps the place and the Ready moment, so undo puts the task
 * back in its old position, and clears the copy kept for undoing the sort.
 */
export async function finishTask(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, changeId }: { id: string; changeId: string },
  now: Date,
): Promise<FinishResult> {
  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };

    if (task.last_change_id === changeId) return { ok: true, task: { id } };
    if (task.state !== "ready") return { ok: false, code: "changed" };

    await product
      .updateTable("tasks")
      .set({
        state: "done",
        done_at: now,
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    return { ok: true, task: { id } };
  });
}
