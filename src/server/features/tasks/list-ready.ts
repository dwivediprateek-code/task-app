import type { Kysely } from "kysely";
import { isComingBack } from "../../../shared/dates.ts";
import { compareReady } from "../../../shared/ready.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { projectsById } from "../projects/index.ts";

export type ReadyTask = {
  id: string;
  words: string;
  placeId: string;
  readySince: string;
  /** AC-004.2: Ready shows a task's project under its words. */
  projectId: string | null;
  projectName: string | null;
  /** AC-005.1: a due date, which also decides the order. */
  dueOn: string | null;
  /** AC-005.3: the day it waits for, or null when that day has come. */
  bringBackOn: string | null;
};

/**
 * AC-002.7 and AC-005.3: everything Ready, in due order. A task waiting for a day is left out of
 * Ready and its counts until that day starts; a retry never doubles the list.
 */
export async function listReady(
  withAccount: Database["withAccount"],
  accountId: string,
  today: string,
): Promise<ReadyTask[]> {
  return withAccount(accountId, async (product) => {
    const rows = await product
      .selectFrom("tasks")
      .select(["id", "words", "place_id", "ready_since", "project_id", "due_on", "bring_back_on"])
      .where("state", "=", "ready")
      .execute();

    const projectIds = rows.flatMap((row) => (row.project_id ? [row.project_id] : []));
    const projects = await projectsById(product, projectIds);

    return (
      rows
        // AC-004.9: a Later project's tasks show only inside it.
        .filter((row) => !row.project_id || projects.get(row.project_id)?.state !== "later")
        .filter((row) => !isComingBack({ state: "ready", bringBackOn: row.bring_back_on }, today))
        .flatMap((row) =>
          row.place_id && row.ready_since
            ? [
                {
                  id: row.id,
                  words: row.words,
                  placeId: row.place_id,
                  readySince: row.ready_since.toISOString(),
                  projectId: row.project_id,
                  projectName: row.project_id ? (projects.get(row.project_id)?.name ?? null) : null,
                  dueOn: row.due_on,
                  bringBackOn:
                    row.bring_back_on !== null && row.bring_back_on > today
                      ? row.bring_back_on
                      : null,
                },
              ]
            : [],
        )
        .sort(compareReady)
    );
  });
}

/** One Ready task with its project's name, for an answer that isn't a whole list. */
export async function readyTaskFor(
  product: Kysely<ProductTables>,
  task: {
    id: string;
    words: string;
    place_id: string | null;
    ready_since: Date | null;
    project_id: string | null;
    due_on: string | null;
    bring_back_on: string | null;
  },
  today: string,
): Promise<ReadyTask> {
  const project = task.project_id
    ? (await projectsById(product, [task.project_id])).get(task.project_id)
    : undefined;
  return {
    id: task.id,
    words: task.words,
    placeId: task.place_id ?? "",
    readySince: task.ready_since?.toISOString() ?? "",
    projectId: task.project_id,
    projectName: project?.name ?? null,
    dueOn: task.due_on,
    // AC-005.3: a Ready task whose day has come has done with its date.
    bringBackOn:
      task.bring_back_on !== null && task.bring_back_on <= today ? null : task.bring_back_on,
  };
}
