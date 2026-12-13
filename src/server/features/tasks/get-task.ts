import type { Database } from "../../db/open-database.ts";
import type { TaskRow, TaskState } from "../../db/tables.ts";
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
};

export function taskDetailOf(task: TaskRow): TaskDetail {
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
  };
}

/** The whole task loads when it is opened, not with a list. */
export async function getTask(
  withAccount: Database["withAccount"],
  accountId: string,
  id: string,
): Promise<TaskDetail | null> {
  if (!isTaskId(id)) return null;
  const task = await withAccount(accountId, (product) =>
    product.selectFrom("tasks").selectAll().where("id", "=", id).executeTakeFirst(),
  );
  return task ? taskDetailOf(task) : null;
}
