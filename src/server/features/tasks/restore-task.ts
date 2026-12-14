import type { Kysely } from "kysely";
import { isComingBack } from "../../../shared/dates.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskState } from "../../db/tables.ts";
import { anywherePlaceId, hasPlace } from "../places/index.ts";
import { findProject } from "../projects/index.ts";
import { bringBackDue } from "./bring-back.ts";
import { lockTask, recordChange } from "./change.ts";
import { type MovedTask, movedTaskOf } from "./move-task.ts";
import { settleProject } from "./settle-project.ts";

export type RestoreResult =
  | {
      ok: true;
      task: MovedTask;
      placeReplaced: boolean;
      hiddenIn: string | null;
      leftProject: string | null;
      /** AC-005.8: the day it waits for, if it is coming back. */
      comingBackOn: string | null;
      /** AC-005.8: its day had come, so Trash put it in Unsorted instead. */
      returned: boolean;
    }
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
  today: string,
): Promise<RestoreResult> {
  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    const project = task.project_id ? await findProject(product, task.project_id) : null;
    if (task.last_change_id === changeId) {
      return {
        ok: true,
        task: movedTaskOf(task, project ?? undefined),
        placeReplaced: false,
        hiddenIn: null,
        leftProject: null,
        comingBackOn: isComingBack({ state: task.state, bringBackOn: task.bring_back_on }, today)
          ? task.bring_back_on
          : null,
        returned: false,
      };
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
    // R-007: a task restored into a finished or deleted project comes back without one.
    const settle = project
      ? settleProject({
          project: { id: project.id, name: project.name, state: project.state },
          to: target,
        })
      : { projectId: task.project_id, hiddenIn: null, leftProject: null };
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
        project_id: settle.projectId,
        // AC-004.10: a task restored on its own no longer belongs to a project in Trash.
        trashed_with_project: false,
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    // AC-005.8: a Later task whose day has come goes straight back to Unsorted, once, here.
    let returned = false;
    if (target === "later" && task.bring_back_on !== null && task.bring_back_on <= today) {
      const count = await bringBackDue(product, { today, now });
      if (count > 0) {
        returned = true;
        // A restored task that returned takes the restore's change ID, so a retry isn't "changed".
        await product
          .updateTable("tasks")
          .set({ last_change_id: changeId })
          .where("id", "=", id)
          .execute();
      }
    }

    const saved = await product
      .selectFrom("tasks")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    const comingBackOn = isComingBack(
      { state: saved.state, bringBackOn: saved.bring_back_on },
      today,
    )
      ? saved.bring_back_on
      : null;

    return {
      ok: true,
      placeReplaced,
      hiddenIn: settle.hiddenIn,
      leftProject: settle.leftProject,
      comingBackOn,
      returned,
      task: {
        ...movedTaskOf(
          saved,
          saved.project_id
            ? { name: project?.name ?? "", state: project?.state ?? "active" }
            : undefined,
        ),
        trashedAt: null,
      },
    };
  });
}
