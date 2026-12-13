import type { Kysely } from "kysely";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskRow, TaskState } from "../../db/tables.ts";
import { projectsById } from "../projects/index.ts";
import { isTaskId } from "./task-id.ts";

export type TaskDetail = {
  id: string;
  words: string;
  note: string;
  state: TaskState;
  placeId: string | null;
  withWhom: string | null;
  handedOverOn: string | null;
  readySince: string | null;
  doneAt: string | null;
  trashedAt: string | null;
  lastChangeId: string | null;
  /** AC-004.11: the project it is in, and its name, both null for a task in none. */
  projectId: string | null;
  projectName: string | null;
};

export function taskDetailOf(task: TaskRow, projectName: string | null = null): TaskDetail {
  return {
    id: task.id,
    words: task.words,
    note: task.note,
    state: task.state,
    placeId: task.place_id,
    withWhom: task.with_whom,
    handedOverOn: task.handed_over_on,
    readySince: task.ready_since?.toISOString() ?? null,
    doneAt: task.done_at?.toISOString() ?? null,
    trashedAt: task.trashed_at?.toISOString() ?? null,
    lastChangeId: task.last_change_id,
    projectId: task.project_id,
    projectName,
  };
}

/** The same, with its project's name, so every answer says where the task is (AC-004.11). */
export async function taskDetailFor(
  product: Kysely<ProductTables>,
  task: TaskRow,
): Promise<TaskDetail> {
  if (!task.project_id) return taskDetailOf(task);
  const project = (await projectsById(product, [task.project_id])).get(task.project_id);
  return taskDetailOf(task, project?.name ?? null);
}

/** The whole task loads when it is opened, not with a list. */
export async function getTask(
  withAccount: Database["withAccount"],
  accountId: string,
  id: string,
): Promise<TaskDetail | null> {
  if (!isTaskId(id)) return null;
  return withAccount(accountId, async (product) => {
    const task = await product
      .selectFrom("tasks")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();
    return task ? taskDetailFor(product, task) : null;
  });
}
