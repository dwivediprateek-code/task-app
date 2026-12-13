import type { Database } from "../../db/open-database.ts";
import { isTaskId } from "./task-id.ts";

export type ThoughtDetail = { id: string; words: string; note: string };

/** The note loads when opened, not with the list (design, "Alternatives rejected"). */
export async function getTask(
  withAccount: Database["withAccount"],
  accountId: string,
  id: string,
): Promise<ThoughtDetail | null> {
  if (!isTaskId(id)) return null;
  const task = await withAccount(accountId, (product) =>
    product
      .selectFrom("tasks")
      .select(["id", "words", "note"])
      .where("id", "=", id)
      .executeTakeFirst(),
  );
  return task ?? null;
}
