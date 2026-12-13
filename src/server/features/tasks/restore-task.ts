import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskState } from "../../db/tables.ts";
import { anywherePlaceId, hasPlace } from "../places/index.ts";
import { lockTask, recordChange } from "./change.ts";
import { type MovedTask, movedTaskOf } from "./move-task.ts";

export type RestoreResult =
  | { ok: true; task: MovedTask; placeReplaced: boolean }
  | { ok: false; code: "not_found" | "changed" | "place_not_found" };

/**
 * AC-003.7: a task returns to the state it had. A place that has gone becomes Anywhere, and the
 * answer says so. After 30 days the task is gone even if the purge has not run yet.
 */
export async function restoreTask(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, changeId, undoes }: { id: string; changeId: string; undoes: string },
  now: Date,
): Promise<RestoreResult> {
  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    if (task.last_change_id === changeId) {
      return { ok: true, task: movedTaskOf(task), placeReplaced: false };
    }
    if (task.last_change_id !== undoes) return { ok: false, code: "changed" };
    if (
      task.state !== "trashed" ||
      task.state_before_trash === null ||
      task.state_before_trash === "trashed" ||
      task.trashed_at === null ||
      now.getTime() - task.trashed_at.getTime() >= 30 * 24 * 60 * 60 * 1000
    ) {
      return { ok: false, code: task.state === "trashed" ? "not_found" : "changed" };
    }

    const target = task.state_before_trash as TaskState;
    let placeId = task.place_id;
    let placeReplaced = false;
    if (placeId !== null && !(await hasPlace(product, placeId))) {
      placeId = await anywherePlaceId(product);
      placeReplaced = true;
      if (placeId === null) return { ok: false, code: "place_not_found" };
    }
    if (target === "ready" && placeId === null) {
      placeId = await anywherePlaceId(product);
      placeReplaced = true;
      if (placeId === null) return { ok: false, code: "place_not_found" };
    }

    const keepsName = target === "with_others" || target === "done";
    const keepsPlace = target === "ready" || target === "later" || target === "done";
    await product
      .updateTable("tasks")
      .set({
        state: target,
        place_id: keepsPlace ? placeId : null,
        ready_since: target === "ready" ? (task.ready_since ?? now) : null,
        done_at: target === "done" ? (task.done_at ?? now) : null,
        with_whom: keepsName ? task.with_whom : null,
        handed_over_on: keepsName ? task.handed_over_on : null,
        state_before_trash: null,
        trashed_at: null,
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    return {
      ok: true,
      placeReplaced,
      task: {
        ...movedTaskOf(task),
        state: target,
        placeId: keepsPlace ? placeId : null,
        readySince: target === "ready" ? (task.ready_since ?? now) : null,
        doneAt: target === "done" ? (task.done_at ?? now) : null,
        withWhom: keepsName ? task.with_whom : null,
        handedOverOn: keepsName ? task.handed_over_on : null,
        trashedAt: null,
      },
    };
  });
}
