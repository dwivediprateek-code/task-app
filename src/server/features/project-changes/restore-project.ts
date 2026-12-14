import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { findProject, type ProjectView, projectViewOf } from "../projects/index.ts";
import { bringBackDue, countDueBackForProject, restoreProjectTasks } from "../tasks/index.ts";

const day = 24 * 60 * 60 * 1000;

export type RestoreProjectResult =
  | { ok: true; project: ProjectView; placesReplaced: number; returned: number }
  | { ok: false; code: "not_found" | "changed" };

/**
 * AC-004.10: a project comes back to the state it had, with the tasks deleted along with it.
 * After 30 days it is gone for good. A repeat of the last change answers with the project as it is.
 */
export async function restoreProject(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, changeId }: { id: string; changeId: string },
  now: Date,
  today: string,
): Promise<RestoreProjectResult> {
  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const project = await findProject(product, id);
    if (!project) return { ok: false, code: "not_found" };
    if (project.last_change_id === changeId) {
      return { ok: true, project: projectViewOf(project), placesReplaced: 0, returned: 0 };
    }
    if (
      project.state !== "trashed" ||
      project.trashed_at === null ||
      project.state_before_trash === null
    ) {
      return { ok: false, code: "changed" };
    }
    if (now.getTime() - project.trashed_at.getTime() >= 30 * day) {
      return { ok: false, code: "not_found" };
    }

    const placesReplaced = await restoreProjectTasks(product, id, changeId, now);
    // AC-005.10: a restored project that is active lets its waiting tasks return at once.
    const becomingActive = project.state_before_trash === "active";
    const returned = becomingActive ? await countDueBackForProject(product, id, today) : 0;
    const saved = await product
      .updateTable("projects")
      .set({
        state: project.state_before_trash,
        state_before_trash: null,
        trashed_at: null,
        last_change_id: changeId,
        updated_at: now,
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirstOrThrow();
    if (becomingActive) await bringBackDue(product, { today, now });
    return { ok: true, project: projectViewOf(saved), placesReplaced, returned };
  });
}
