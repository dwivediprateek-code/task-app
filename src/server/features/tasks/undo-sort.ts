import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { lockTask, recordChange } from "./change.ts";

export type LooseEnd = { id: string; words: string };

export type UndoSortResult =
  | { ok: true; task: LooseEnd }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" };

/**
 * AC-002.5: the copy kept before sorting goes back exactly, so the loose end returns to Unsorted
 * with its original words, note and place in the list.
 */
export async function undoSort(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, changeId, undoes }: { id: string; changeId: string; undoes: string },
  now: Date,
): Promise<UndoSortResult> {
  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };

    // A retry of an undo that already happened changes nothing (design, "A repeat").
    if (task.last_change_id === changeId) {
      return { ok: true, task: { id, words: task.words } };
    }
    if (
      task.state !== "ready" ||
      task.last_change_id !== undoes ||
      task.words_before_sort === null ||
      task.note_before_sort === null
    ) {
      return { ok: false, code: "changed" };
    }

    await product
      .updateTable("tasks")
      .set({
        state: "unsorted",
        words: task.words_before_sort,
        note: task.note_before_sort,
        place_id: null,
        ready_since: null,
        done_at: null,
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    return { ok: true, task: { id, words: task.words_before_sort } };
  });
}
