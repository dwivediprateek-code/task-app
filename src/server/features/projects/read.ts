import type { Kysely } from "kysely";
import type { ProjectState } from "../../../shared/projects.ts";
import type { ProductTables, ProjectRow } from "../../db/tables.ts";

/** The projects in one state, without loading their tasks. */
export async function projectsIn(
  product: Kysely<ProductTables>,
  state: ProjectState,
): Promise<ProjectRow[]> {
  return product.selectFrom("projects").selectAll().where("state", "=", state).execute();
}

/** One project, or null when it is missing or belongs to another account. */
export async function findProject(
  product: Kysely<ProductTables>,
  id: string,
): Promise<ProjectRow | null> {
  const project = await product
    .selectFrom("projects")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  return project ?? null;
}

export type ProjectNameAndState = { name: string; state: ProjectState };

/** The name and state of many projects in one query, so a list never asks once per task. */
export async function projectsById(
  product: Kysely<ProductTables>,
  ids: readonly string[],
): Promise<Map<string, ProjectNameAndState>> {
  if (ids.length === 0) return new Map();
  const rows = await product
    .selectFrom("projects")
    .select(["id", "name", "state"])
    .where("id", "in", [...ids])
    .execute();
  return new Map(rows.map((row) => [row.id, { name: row.name, state: row.state }]));
}

/** Whole project rows for a reset's chosen items, in one query. */
export async function projectRowsById(
  product: Kysely<ProductTables>,
  ids: readonly string[],
): Promise<Map<string, ProjectRow>> {
  if (ids.length === 0) return new Map();
  const rows = await product
    .selectFrom("projects")
    .selectAll()
    .where("id", "in", [...ids])
    .execute();
  return new Map(rows.map((row) => [row.id, row]));
}
