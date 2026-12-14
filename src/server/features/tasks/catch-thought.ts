import { noteLimit, wordsLimit } from "../../../shared/split-thought.ts";
import { countCharacters } from "../../../shared/text.ts";
import type { Database } from "../../db/open-database.ts";
import { isTaskId } from "./task-id.ts";

export type Thought = { id: string; words: string; hasNote: boolean };

export type CatchThoughtFields = {
  id?: "invalid";
  words?: "missing" | "too_long";
  note?: "too_long";
};

export type CatchThoughtResult =
  | { ok: true; task: Thought; created: boolean }
  | { ok: false; code: "invalid"; fields: CatchThoughtFields }
  | { ok: false; code: "not_found" };

/**
 * AC-001.5, AC-001.6, AC-001.7: one task per thought, even when the same ID arrives twice, and
 * another account's ID is not found (R-002). `created` says 201 or 200.
 */
export async function catchThought(
  withAccount: Database["withAccount"],
  accountId: string,
  { id, words, note }: { id: string; words: string; note: string },
  now: Date,
): Promise<CatchThoughtResult> {
  const fields: CatchThoughtFields = {};
  if (!isTaskId(id)) fields.id = "invalid";
  const trimmed = words.trim();
  if (trimmed === "") fields.words = "missing";
  else if (countCharacters(trimmed) > wordsLimit) fields.words = "too_long";
  if (countCharacters(note) > noteLimit) fields.note = "too_long";
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  return withAccount(accountId, async (product) => {
    // The database shows only this account's rows, so another account's ID inserts nothing.
    const inserted = await product
      .insertInto("tasks")
      .values({
        id,
        account_id: accountId,
        words: trimmed,
        note,
        state: "unsorted",
        trashed_with_project: false,
        created_at: now,
        updated_at: now,
      })
      .onConflict((conflict) => conflict.column("id").doNothing())
      .returning("id")
      .execute();
    const task = await product
      .selectFrom("tasks")
      .select(["id", "words", "note"])
      .where("id", "=", id)
      .executeTakeFirst();
    if (!task) return { ok: false, code: "not_found" };

    return {
      ok: true,
      created: inserted.length > 0,
      task: { id: task.id, words: task.words, hasNote: task.note !== "" },
    };
  });
}
