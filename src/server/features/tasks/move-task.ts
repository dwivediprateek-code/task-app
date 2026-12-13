import type { Kysely } from "kysely";
import { keepOriginal, oneLine } from "../../../shared/sort-card.ts";
import { wordsLimit } from "../../../shared/split-thought.ts";
import { countCharacters } from "../../../shared/text.ts";
import { checkWithWhom, withWhomName } from "../../../shared/with-whom.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskState } from "../../db/tables.ts";
import { hasPlace } from "../places/index.ts";
import { lockTask, recordChange } from "./change.ts";

export type QuickMove = "later" | "done" | "trashed";

export type MovedTask = {
  id: string;
  state: TaskState;
  words: string;
  placeId: string | null;
  readySince: null;
  withWhom: string | null;
  handedOverOn: string | null;
  doneAt: Date | null;
  trashedAt: Date | null;
};

export type MoveFields = {
  words?: "too_long";
  withWhom?: "missing" | "too_long";
  note?: "too_long";
};

export type MoveResult =
  | { ok: true; task: MovedTask }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "wrong_state" }
  | { ok: false; code: "invalid"; fields: MoveFields };

function viewOf(task: {
  id: string;
  state: TaskState;
  words: string;
  place_id: string | null;
  with_whom: string | null;
  handed_over_on: string | null;
  done_at: Date | null;
  trashed_at: Date | null;
}): MovedTask {
  return {
    id: task.id,
    state: task.state,
    words: task.words,
    placeId: task.place_id,
    readySince: null,
    withWhom: task.with_whom,
    handedOverOn: task.handed_over_on,
    doneAt: task.done_at,
    trashedAt: task.trashed_at,
  };
}

/**
 * AC-003.2 and AC-003.3: Keep for later, Already done and Delete from a card. The original words
 * and note are copied first, so one Undo covers all four card actions.
 */
export async function moveTask(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    id,
    changeId,
    to,
    words,
    placeId,
    withWhom,
    today,
  }: {
    id: string;
    changeId: string;
    to: QuickMove;
    words?: string;
    placeId?: string;
    withWhom?: string;
    today: string;
  },
  now: Date,
): Promise<MoveResult> {
  const fields: MoveFields = {};
  const line = words === undefined ? null : oneLine(words);
  if (line !== null && countCharacters(line) > wordsLimit) fields.words = "too_long";
  const name = to === "done" && withWhom !== undefined ? withWhomName(withWhom) : null;
  if (name !== null) {
    const problem = checkWithWhom(withWhom ?? "");
    if (problem) fields.withWhom = problem;
  }
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    if (task.last_change_id === changeId) return { ok: true, task: viewOf(task) };
    if (task.state !== "unsorted") return { ok: false, code: "wrong_state" };

    const chosenPlace = name === null && placeId ? placeId : null;
    if (chosenPlace && !(await hasPlace(product, chosenPlace))) {
      return { ok: false, code: "place_not_found" };
    }

    const savedWords = line === null || line === "" ? task.words : line;
    const kept = keepOriginal({ original: task.words, words: savedWords, note: task.note });
    if (!kept.ok) return { ok: false, code: "invalid", fields: { note: "too_long" } };

    if (to === "trashed") {
      await product
        .updateTable("tasks")
        .set({
          state: "trashed",
          state_before_trash: "unsorted",
          trashed_at: now,
          words_before_sort: task.words,
          note_before_sort: task.note,
          ...recordChange(changeId, now),
        })
        .where("id", "=", id)
        .execute();
      return {
        ok: true,
        task: {
          id,
          state: "trashed",
          words: task.words,
          placeId: null,
          readySince: null,
          withWhom: null,
          handedOverOn: null,
          doneAt: null,
          trashedAt: now,
        },
      };
    }

    const done = to === "done";
    await product
      .updateTable("tasks")
      .set({
        state: to,
        words: savedWords,
        note: kept.note,
        place_id: chosenPlace,
        ready_since: null,
        done_at: done ? now : null,
        with_whom: done ? name : null,
        handed_over_on: done && name !== null ? today : null,
        trashed_at: null,
        state_before_trash: null,
        words_before_sort: task.words,
        note_before_sort: task.note,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    return {
      ok: true,
      task: {
        id,
        state: to,
        words: savedWords,
        placeId: chosenPlace,
        readySince: null,
        withWhom: done ? name : null,
        handedOverOn: done && name !== null ? today : null,
        doneAt: done ? now : null,
        trashedAt: null,
      },
    };
  });
}
