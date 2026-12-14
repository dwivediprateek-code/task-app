import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { findProject } from "../projects/index.ts";
import { lockTask, recordChange } from "./change.ts";
import { type ReadyTask, readyTaskFor } from "./list-ready.ts";
import { settleProject } from "./settle-project.ts";

export type UndoFinishResult =
  | { ok: true; task: ReadyTask; hiddenIn: string | null; leftProject: string | null }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" };

/** AC-002.9: undo puts it back where it was. The Ready moment was never touched. */
export async function undoFinish(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, changeId, undoes }: { id: string; changeId: string; undoes: string },
  now: Date,
  today: string,
): Promise<UndoFinishResult> {
  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };

    const project = task.project_id ? await findProject(product, task.project_id) : null;
    const settle = project
      ? settleProject({
          project: { id: project.id, name: project.name, state: project.state },
          to: "ready",
        })
      : { projectId: task.project_id, hiddenIn: null, leftProject: null };

    if (task.last_change_id === changeId) {
      const current = { ...task, project_id: settle.projectId };
      return {
        ok: true,
        task: await readyTaskFor(product, current, today),
        hiddenIn: settle.hiddenIn,
        leftProject: settle.leftProject,
      };
    }
    if (task.state !== "done" || task.last_change_id !== undoes) {
      return { ok: false, code: "changed" };
    }

    await product
      .updateTable("tasks")
      .set({
        state: "ready",
        done_at: null,
        project_id: settle.projectId,
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    return {
      ok: true,
      task: await readyTaskFor(product, { ...task, project_id: settle.projectId }, today),
      hiddenIn: settle.hiddenIn,
      leftProject: settle.leftProject,
    };
  });
}
