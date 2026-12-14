import type { Kysely } from "kysely";
import { checkProject } from "../../../shared/projects.ts";
import { oneLine } from "../../../shared/sort-card.ts";
import type { ProductTables } from "../../db/tables.ts";
import { findProject } from "../projects/index.ts";

export type CardProject = { id: string; name?: string | undefined };

export type CardProjectResult =
  | { ok: true; projectId: string | null; projectName: string | null }
  | { ok: false; code: "project_not_found" }
  | { ok: false; code: "project_not_active" };

/** AC-004.4: a name is required only for a project the card makes. */
export function cardProjectNameProblem(
  project: CardProject | undefined,
): "missing" | "too_long" | null {
  if (!project || project.name === undefined) return null;
  return checkProject({ name: project.name, doneWhen: "" }).fields.name ?? null;
}

/**
 * AC-004.4: the project a card joins, or the one it makes. If a project with this ID is already
 * here the task joins it; the card's new name is used only when this card made it.
 */
export async function resolveCardProject(
  product: Kysely<ProductTables>,
  accountId: string,
  { project, changeId, now }: { project: CardProject; changeId: string; now: Date },
): Promise<CardProjectResult> {
  const existing = await findProject(product, project.id);
  if (existing) {
    if (existing.state !== "active") return { ok: false, code: "project_not_active" };
    if (project.name !== undefined && existing.last_change_id === changeId) {
      const saved = await product
        .updateTable("projects")
        .set({ name: oneLine(project.name), updated_at: now })
        .where("id", "=", existing.id)
        .returningAll()
        .executeTakeFirstOrThrow();
      return { ok: true, projectId: saved.id, projectName: saved.name };
    }
    return { ok: true, projectId: existing.id, projectName: existing.name };
  }

  if (project.name === undefined) return { ok: false, code: "project_not_found" };
  const inserted = await product
    .insertInto("projects")
    .values({
      id: project.id,
      account_id: accountId,
      name: oneLine(project.name),
      done_when: "",
      state: "active",
      state_before_trash: null,
      finished_at: null,
      trashed_at: null,
      last_change_id: changeId,
      created_at: now,
      updated_at: now,
    })
    .onConflict((conflict) => conflict.column("id").doNothing())
    .returningAll()
    .executeTakeFirst();
  // Another account may hold the ID; nothing of theirs is touched.
  if (!inserted) return { ok: false, code: "project_not_found" };
  return { ok: true, projectId: inserted.id, projectName: inserted.name };
}

/**
 * AC-004.4: undo removes a project this card made, but only while nothing else is in it and
 * nothing has changed it since. Answers whether it went.
 */
export async function removeCardProject(
  product: Kysely<ProductTables>,
  projectId: string,
  cardChangeId: string,
): Promise<boolean> {
  const project = await findProject(product, projectId);
  if (!project || project.last_change_id !== cardChangeId) return false;
  const joined = await product
    .selectFrom("tasks")
    .select("id")
    .where("project_id", "=", projectId)
    .limit(1)
    .executeTakeFirst();
  if (joined) return false;
  await product.deleteFrom("projects").where("id", "=", projectId).execute();
  return true;
}
