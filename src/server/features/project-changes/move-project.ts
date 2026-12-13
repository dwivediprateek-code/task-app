import type { ProjectState } from "../../../shared/projects.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { findProject, type ProjectView, projectViewOf } from "../projects/index.ts";

export type MoveProjectFields = { to?: "invalid" };

export type MoveProjectResult =
  | { ok: true; project: ProjectView }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" }
  | { ok: false; code: "invalid"; fields: MoveProjectFields };

/**
 * AC-004.9: Later and back. Moving to Later changes only the project, so its tasks come back
 * exactly as they were. A repeat of the last change answers with the project as it is.
 */
export async function moveProject(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    id,
    changeId,
    from,
    to,
  }: {
    id: string;
    changeId: string;
    from: ProjectState;
    to: ProjectState;
  },
  now: Date,
): Promise<MoveProjectResult> {
  const reopening = to === "active" && (from === "later" || from === "finished");
  if (!(from === "active" && to === "later") && !reopening) {
    return { ok: false, code: "invalid", fields: { to: "invalid" } };
  }

  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const project = await findProject(product, id);
    if (!project) return { ok: false, code: "not_found" };
    if (project.last_change_id === changeId) {
      return { ok: true, project: projectViewOf(project) };
    }
    if (project.state !== from) return { ok: false, code: "changed" };

    const saved = await product
      .updateTable("projects")
      .set({
        state: to,
        ...(reopening ? { finished_at: null } : {}),
        last_change_id: changeId,
        updated_at: now,
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirstOrThrow();
    return { ok: true, project: projectViewOf(saved) };
  });
}
