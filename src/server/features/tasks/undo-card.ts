import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { findProject } from "../projects/index.ts";
import { removeCardProject } from "./card-project.ts";
import { lockTask, recordChange } from "./change.ts";

export type LooseEnd = { id: string; words: string };

export type UndoCardResult =
  | {
      ok: true;
      task: LooseEnd;
      /** AC-004.4: the project the card made, if it is still there. */
      project: { id: string; name: string } | null;
      projectKept: boolean;
    }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" };

/**
 * AC-002.5, AC-003.3 and AC-004.4: the copy kept before any card action goes back exactly, and a
 * project the card made goes too unless something else is in it or it changed since.
 */
export async function undoCard(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, changeId, undoes }: { id: string; changeId: string; undoes: string },
  now: Date,
): Promise<UndoCardResult> {
  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };

    // A retry of an undo that already happened changes nothing (design, "A repeat").
    if (task.last_change_id === changeId) {
      return { ok: true, task: { id, words: task.words }, project: null, projectKept: false };
    }
    const fromCard = ["ready", "with_others", "later", "done", "trashed"] as const;
    if (
      !(fromCard as readonly string[]).includes(task.state) ||
      task.last_change_id !== undoes ||
      task.words_before_sort === null ||
      task.note_before_sort === null
    ) {
      return { ok: false, code: "changed" };
    }

    const project = task.project_id ? await findProject(product, task.project_id) : null;

    await product
      .updateTable("tasks")
      .set({
        state: "unsorted",
        words: task.words_before_sort,
        note: task.note_before_sort,
        place_id: null,
        ready_since: null,
        done_at: null,
        with_whom: null,
        handed_over_on: null,
        due_on: null,
        bring_back_on: null,
        state_before_trash: null,
        trashed_at: null,
        project_id: null,
        trashed_with_project: false,
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    const kept = project ? !(await removeCardProject(product, project.id, undoes)) : false;
    return {
      ok: true,
      task: { id, words: task.words_before_sort },
      project: kept && project ? { id: project.id, name: project.name } : null,
      projectKept: kept,
    };
  });
}
