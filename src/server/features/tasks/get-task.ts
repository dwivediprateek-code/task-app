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
  /** AC-005.6: the dates it carries, if any. */
  dueOn: string | null;
  bringBackOn: string | null;
};

/**
 * AC-005.3 and AC-005.6: a Ready task whose day has come has done with its date, so it no longer
 * shows. A Later one always says its day, so it can be changed inside a Later project.
 */
export function taskDetailOf(
  task: TaskRow,
  projectName: string | null = null,
  today: string | null = null,
): TaskDetail {
  const bringBackSpent =
    today !== null &&
    task.state === "ready" &&
    task.bring_back_on !== null &&
    task.bring_back_on <= today;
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
    dueOn: task.due_on,
    bringBackOn: bringBackSpent ? null : task.bring_back_on,
  };
}

/** The same, with its project's name, so every answer says where the task is (AC-004.11). */
export async function taskDetailFor(
  product: Kysely<ProductTables>,
  task: TaskRow,
  today: string | null = null,
): Promise<TaskDetail> {
  if (!task.project_id) return taskDetailOf(task, null, today);
  const project = (await projectsById(product, [task.project_id])).get(task.project_id);
  return taskDetailOf(task, project?.name ?? null, today);
}

/** The whole task loads when it is opened, not with a list. */
export async function getTask(
  withAccount: Database["withAccount"],
  accountId: string,
  id: string,
  today: string,
): Promise<TaskDetail | null> {
  if (!isTaskId(id)) return null;
  return withAccount(accountId, async (product) => {
    const task = await product
      .selectFrom("tasks")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();
    return task ? taskDetailFor(product, task, today) : null;
  });
}
