import type { ProjectState } from "../../../shared/projects.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { findProject, type ProjectView, projectViewOf } from "../projects/index.ts";
import {
  bringBackDue,
  countDueBackForProject,
  countProjectTasksForTrash,
  countUnfinishedProjectTasks,
  finishProjectTasks,
  keepProjectTasksOut,
  releaseProjectTasks,
  trashProjectTasks,
} from "../tasks/index.ts";

export type MoveProjectFields = { to?: "invalid"; tasks?: "invalid" };

export type ChoiceCounts = { tasks: number; done: number };

export type MoveProjectResult =
  | { ok: true; project: ProjectView; returned: number }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" }
  | { ok: false; code: "choose"; counts: ChoiceCounts }
  | { ok: false; code: "invalid"; fields: MoveProjectFields };

/**
 * AC-004.8 and AC-004.9: finishing asks before it touches anything, and the question always counts
 * what is really there. Moving to Later changes only the project, so its tasks come back as they
 * were. A repeat of the last change answers with the project as it is.
 */
export async function moveProject(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    id,
    changeId,
    from,
    to,
    tasks,
    today,
  }: {
    id: string;
    changeId: string;
    from: ProjectState;
    to: ProjectState;
    tasks?: "finish" | "keep" | "delete";
    today: string;
  },
  now: Date,
): Promise<MoveProjectResult> {
  const finishing = from === "active" && to === "finished";
  const reopening = to === "active" && (from === "later" || from === "finished");
  const toLater = from === "active" && to === "later";
  const trashing = to === "trashed" && from !== "trashed";
  if (!finishing && !reopening && !toLater && !trashing) {
    return { ok: false, code: "invalid", fields: { to: "invalid" } };
  }

  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const project = await findProject(product, id);
    if (!project) return { ok: false, code: "not_found" };
    if (project.last_change_id === changeId) {
      return { ok: true, project: projectViewOf(project), returned: 0 };
    }
    if (project.state !== from) return { ok: false, code: "changed" };

    if (finishing) {
      const unfinished = await countUnfinishedProjectTasks(product, id);
      if (unfinished > 0) {
        if (tasks === undefined) {
          return { ok: false, code: "choose", counts: { tasks: unfinished, done: 0 } };
        }
        if (tasks === "finish") {
          await finishProjectTasks(product, id, changeId, now);
        } else if (tasks === "keep") {
          await releaseProjectTasks(product, id, changeId, now);
        } else {
          return { ok: false, code: "invalid", fields: { tasks: "invalid" } };
        }
      }
    }

    if (trashing) {
      const counts = await countProjectTasksForTrash(product, id);
      if (counts.tasks > 0) {
        if (tasks === undefined) return { ok: false, code: "choose", counts };
        if (tasks === "delete") {
          await trashProjectTasks(product, id, changeId, now);
        } else if (tasks === "keep") {
          await keepProjectTasksOut(product, id, changeId, now);
        } else {
          return { ok: false, code: "invalid", fields: { tasks: "invalid" } };
        }
      }
    }

    // AC-005.10: making a project active lets its waiting tasks return, in this same change.
    let dueBack = 0;
    if (reopening) dueBack = await countDueBackForProject(product, id, today);

    const saved = await product
      .updateTable("projects")
      .set({
        state: to,
        ...(finishing ? { finished_at: now } : {}),
        ...(reopening ? { finished_at: null } : {}),
        ...(trashing ? { state_before_trash: from, trashed_at: now } : {}),
        // AC-006.7: putting a project in Later counts as looking at it today.
        ...(toLater ? { last_looked_at: now } : {}),
        last_change_id: changeId,
        updated_at: now,
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirstOrThrow();
    if (reopening) await bringBackDue(product, { today, now });
    return { ok: true, project: projectViewOf(saved), returned: dueBack };
  });
}
