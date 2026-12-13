import type { Kysely } from "kysely";
import { oneLine } from "../../../shared/sort-card.ts";
import { noteLimit, wordsLimit } from "../../../shared/split-thought.ts";
import { countCharacters } from "../../../shared/text.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { hasPlace } from "../places/index.ts";
import { lockTask, recordChange } from "./change.ts";
import { type TaskDetail, taskDetailOf } from "./get-task.ts";

export type EditFields = {
  words?: "missing" | "too_long";
  note?: "too_long";
  placeId?: "missing" | "not_allowed";
};

export type EditResult =
  | { ok: true; task: TaskDetail }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "invalid"; fields: EditFields };

/**
 * AC-003.8: a details screen sends only the fields someone changed. Two devices changing different
 * fields both keep their work; the last save wins for the same field.
 */
export async function editTask(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    id,
    changeId,
    words,
    note,
    placeId,
  }: {
    id: string;
    changeId: string;
    words?: string;
    note?: string;
    placeId?: string | null;
  },
  now: Date,
): Promise<EditResult> {
  const fields: EditFields = {};
  const line = words === undefined ? undefined : oneLine(words);
  if (line !== undefined) {
    if (line === "") fields.words = "missing";
    else if (countCharacters(line) > wordsLimit) fields.words = "too_long";
  }
  if (note !== undefined && countCharacters(note) > noteLimit) fields.note = "too_long";
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    if (task.last_change_id === changeId) return { ok: true, task: taskDetailOf(task) };

    if (placeId !== undefined) {
      if (placeId !== null && !(await hasPlace(product, placeId))) {
        return { ok: false, code: "place_not_found" };
      }
      if (task.state === "ready" && placeId === null) {
        return { ok: false, code: "invalid", fields: { placeId: "missing" } };
      }
      if ((task.state === "unsorted" || task.state === "with_others") && placeId !== null) {
        return { ok: false, code: "invalid", fields: { placeId: "not_allowed" } };
      }
    }

    if (words === undefined && note === undefined && placeId === undefined) {
      return { ok: true, task: taskDetailOf(task) };
    }

    await product
      .updateTable("tasks")
      .set({
        ...(line === undefined ? {} : { words: line }),
        ...(note === undefined ? {} : { note }),
        ...(placeId === undefined ? {} : { place_id: placeId }),
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    const saved = await product
      .selectFrom("tasks")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    return { ok: true, task: taskDetailOf(saved) };
  });
}
