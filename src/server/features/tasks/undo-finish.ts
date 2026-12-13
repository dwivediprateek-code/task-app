import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { lockTask, recordChange } from "./change.ts";
import type { ReadyTask } from "./list-ready.ts";

export type UndoFinishResult =
  | { ok: true; task: ReadyTask }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" };

/** AC-002.9: undo puts it back where it was. The Ready moment was never touched. */
export async function undoFinish(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, changeId, undoes }: { id: string; changeId: string; undoes: string },
  now: Date,
): Promise<UndoFinishResult> {
  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };

    if (task.last_change_id === changeId) {
      return { ok: true, task: readyOf(task) };
    }
    if (task.state !== "done" || task.last_change_id !== undoes) {
      return { ok: false, code: "changed" };
    }

    await product
      .updateTable("tasks")
      .set({
        state: "ready",
        done_at: null,
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    return { ok: true, task: readyOf(task) };
  });
}

function readyOf(task: {
  id: string;
  words: string;
  place_id: string | null;
  ready_since: Date | null;
}): ReadyTask {
  return {
    id: task.id,
    words: task.words,
    placeId: task.place_id ?? "",
    readySince: task.ready_since?.toISOString() ?? "",
  };
}
