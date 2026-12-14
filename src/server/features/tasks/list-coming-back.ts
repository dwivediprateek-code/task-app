import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskRow } from "../../db/tables.ts";
import { projectsById } from "../projects/index.ts";
import { laterProjectIds } from "./project-tasks.ts";

/**
 * AC-005.5: one task waiting for a day, as "Coming back" shows it. The shape is a list row's, so
 * the screen is built on the same list component as the others.
 */
export type ComingBackTask = {
  kind: "task";
  id: string;
  lastChangeId: string | null;
  words: string;
  state: "ready" | "later";
  placeId: string | null;
  withWhom: string | null;
  handedOverOn: string | null;
  doneAt: string | null;
  trashedAt: string | null;
  daysLeft: number | null;
  projectId: string | null;
  projectName: string | null;
  trashedWithProject: boolean;
  dueOn: string | null;
  bringBackOn: string;
};

/** Soonest day first, then the due date (none last), then the caught moment, then ID. */
function compareRows(a: TaskRow, b: TaskRow): number {
  const aDay = a.bring_back_on ?? "";
  const bDay = b.bring_back_on ?? "";
  if (aDay !== bDay) return aDay < bDay ? -1 : 1;
  if (a.due_on !== b.due_on) {
    if (a.due_on === null) return 1;
    if (b.due_on === null) return -1;
    return a.due_on < b.due_on ? -1 : 1;
  }
  const byCaught = a.created_at.getTime() - b.created_at.getTime();
  if (byCaught !== 0) return byCaught;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** The rows Ready and Later both leave out, and Coming back shows, in its own order. */
export async function comingBackRows(
  product: Kysely<ProductTables>,
  today: string,
): Promise<TaskRow[]> {
  const rows = await product
    .selectFrom("tasks")
    .selectAll()
    .where("state", "in", ["ready", "later"])
    .where("bring_back_on", ">", today)
    .execute();
  if (rows.length === 0) return rows;
  // AC-005.10: a Later project's tasks wait for the project, so they count as coming back nowhere.
  const hidden = await laterProjectIds(product);
  return rows.filter((row) => !row.project_id || !hidden.has(row.project_id)).sort(compareRows);
}

/** AC-005.5: everything waiting for a day, soonest first, with where it will return. */
export async function listComingBack(
  withAccount: Database["withAccount"],
  accountId: string,
  today: string,
): Promise<ComingBackTask[]> {
  return withAccount(accountId, async (product) => {
    const rows = await comingBackRows(product, today);
    const projects = await projectsById(
      product,
      rows.flatMap((row) => (row.project_id ? [row.project_id] : [])),
    );
    return rows.map((row) => ({
      kind: "task" as const,
      id: row.id,
      lastChangeId: row.last_change_id,
      words: row.words,
      state: row.state as "ready" | "later",
      placeId: row.place_id,
      withWhom: row.with_whom,
      handedOverOn: row.handed_over_on,
      doneAt: row.done_at?.toISOString() ?? null,
      trashedAt: null,
      daysLeft: null,
      projectId: row.project_id,
      projectName: row.project_id ? (projects.get(row.project_id)?.name ?? null) : null,
      trashedWithProject: false,
      dueOn: row.due_on,
      bringBackOn: row.bring_back_on as string,
    }));
  });
}
