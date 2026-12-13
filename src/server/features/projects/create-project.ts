import { checkProject, type ProjectFields } from "../../../shared/projects.ts";
import type { Database } from "../../db/open-database.ts";
import { takeTurn } from "../../db/take-turn.ts";
import { type ProjectView, projectViewOf } from "./project.ts";
import { findProject } from "./read.ts";

export type CreateProjectResult =
  | { ok: true; created: boolean; project: ProjectView }
  | { ok: false; code: "changed" }
  | { ok: false; code: "invalid"; fields: ProjectFields };

/**
 * AC-004.1: adds a project, or answers the same way again when the same change is retried.
 * The device makes the ID, so a retry after a lost answer never makes a second project.
 */
export async function createProject(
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
    name: string;
    doneWhen?: string;
  },
  now: Date,
): Promise<CreateProjectResult> {
  const check = checkProject({ name, doneWhen: doneWhen ?? "" });
  if (Object.keys(check.fields).length > 0) {
    return { ok: false, code: "invalid", fields: check.fields };
  }

  return withAccount(accountId, async (product) => {
    await takeTurn(product);
    const existing = await findProject(product, id);
    if (existing) {
      if (existing.last_change_id !== changeId) return { ok: false, code: "changed" };
      return { ok: true, created: false, project: projectViewOf(existing) };
    }

    const inserted = await product
      .insertInto("projects")
      .values({
        id,
        account_id: accountId,
        name: check.name,
        done_when: check.doneWhen,
        state: "active",
        state_before_trash: null,
        finished_at: null,
        trashed_at: null,
        last_change_id: changeId,
        created_at: now,
        updated_at: now,
      })
      // Another account could hold this ID. Its row is invisible here, so the insert changes nothing.
      .onConflict((conflict) => conflict.column("id").doNothing())
      .returningAll()
      .executeTakeFirst();
    if (!inserted) return { ok: false, code: "changed" };
    return { ok: true, created: true, project: projectViewOf(inserted) };
  });
}
