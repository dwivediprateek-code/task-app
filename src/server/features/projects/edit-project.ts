import { checkProject, type ProjectFields } from "../../../shared/projects.ts";
import { oneLine } from "../../../shared/sort-card.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { type ProjectView, projectViewOf } from "./project.ts";
import { findProject } from "./read.ts";

export type EditProjectResult =
  | { ok: true; project: ProjectView }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "changed" }
  | { ok: false; code: "invalid"; fields: ProjectFields };

/**
 * AC-004.1 and AC-004.12: only the fields someone changed, so two devices editing different
 * fields both keep their work. A repeat of the last change answers with the project as it is.
 */
export async function editProject(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    id,
    changeId,
    name,
    doneWhen,
  }: {
    id: string;
    changeId: string;
    name?: string;
    doneWhen?: string;
  },
  now: Date,
): Promise<EditProjectResult> {
  const cleanName = name === undefined ? undefined : oneLine(name);
  const cleanDoneWhen = doneWhen === undefined ? undefined : oneLine(doneWhen);

  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const project = await findProject(product, id);
    if (!project) return { ok: false, code: "not_found" };
    if (project.last_change_id === changeId) {
      return { ok: true, project: projectViewOf(project) };
    }

    const check = checkProject({
      name: cleanName ?? project.name,
      doneWhen: cleanDoneWhen ?? project.done_when,
    });
    const fields: ProjectFields = {};
    if (cleanName !== undefined && check.fields.name) fields.name = check.fields.name;
    if (cleanDoneWhen !== undefined && check.fields.doneWhen)
      fields.doneWhen = check.fields.doneWhen;
    if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

    if (cleanName === undefined && cleanDoneWhen === undefined) {
      return { ok: true, project: projectViewOf(project) };
    }

    const saved = await product
      .updateTable("projects")
      .set({
        ...(cleanName === undefined ? {} : { name: check.name }),
        ...(cleanDoneWhen === undefined ? {} : { done_when: check.doneWhen }),
        last_change_id: changeId,
        updated_at: now,
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirstOrThrow();
    return { ok: true, project: projectViewOf(saved) };
  });
}
