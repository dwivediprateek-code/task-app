import type { Kysely } from "kysely";
import { checkCard, keepOriginal, oneLine } from "../../../shared/sort-card.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { hasPlace } from "../places/index.ts";
import { lockTask, recordChange } from "./change.ts";

export type SortedTask = {
  id: string;
  words: string;
  placeId: string;
  readySince: Date;
};

export type SortFields = {
  words?: "missing" | "too_long";
  placeId?: "missing";
  note?: "too_long";
};

export type SortResult =
  | { ok: true; task: SortedTask }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "already_sorted" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "invalid"; fields: SortFields };

/**
 * R-005 and AC-002.1 to AC-002.3: one change of state, all or nothing. A repeat with the same
 * change ID applies what it was sent, starting from the copy kept before the first sort.
 */
export async function sortTask(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    id,
    changeId,
    words,
    placeId,
  }: { id: string; changeId: string; words: string; placeId: string },
  now: Date,
): Promise<SortResult> {
  const check = checkCard({ words, placeId });
  const fields: SortFields = { ...check.fields };
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    if (!(await hasPlace(product, placeId))) return { ok: false, code: "place_not_found" };

    const repeated = task.state === "ready" && task.last_change_id === changeId;
    if (task.state !== "unsorted" && !repeated) return { ok: false, code: "already_sorted" };

    const original = repeated ? (task.words_before_sort ?? task.words) : task.words;
    const oldNote = repeated ? (task.note_before_sort ?? task.note) : task.note;
    const kept = keepOriginal({ original, words, note: oldNote });
    if (!kept.ok) return { ok: false, code: "invalid", fields: { note: "too_long" } };

    const readySince = repeated ? (task.ready_since ?? now) : now;
    const savedWords = oneLine(words);
    await product
      .updateTable("tasks")
      .set({
        state: "ready",
        words: savedWords,
        note: kept.note,
        place_id: placeId,
        ready_since: readySince,
        done_at: null,
        words_before_sort: original,
        note_before_sort: oldNote,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    return {
      ok: true,
      task: { id, words: savedWords, placeId, readySince },
    };
  });
}
