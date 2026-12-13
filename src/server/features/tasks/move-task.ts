import type { Kysely } from "kysely";
import { keepOriginal, oneLine } from "../../../shared/sort-card.ts";
import { wordsLimit } from "../../../shared/split-thought.ts";
import { countCharacters } from "../../../shared/text.ts";
import { checkWithWhom, withWhomName } from "../../../shared/with-whom.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskState } from "../../db/tables.ts";
import { hasPlace } from "../places/index.ts";
import { lockTask, recordChange } from "./change.ts";

export type MoveTarget = "ready" | "with_others" | "later" | "done" | "trashed";

export type MovedTask = {
  id: string;
  state: TaskState;
  words: string;
  placeId: string | null;
  readySince: Date | null;
  withWhom: string | null;
  handedOverOn: string | null;
  doneAt: Date | null;
  trashedAt: Date | null;
};

export type MoveFields = {
  words?: "missing" | "too_long";
  placeId?: "missing";
  withWhom?: "missing" | "too_long";
  note?: "too_long";
};

export type MoveResult =
  | { ok: true; task: MovedTask }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "wrong_state" }
  | { ok: false; code: "invalid"; fields: MoveFields };

export function movedTaskOf(task: {
  id: string;
  state: TaskState;
  words: string;
  place_id: string | null;
  ready_since: Date | null;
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
    readySince: task.ready_since,
    withWhom: task.with_whom,
    handedOverOn: task.handed_over_on,
    doneAt: task.done_at,
    trashedAt: task.trashed_at,
  };
}

/**
 * AC-003.1 to AC-003.7: every state change from a card, a list or the task screen. A move from
 * Unsorted is a card action, so it copies the original words and note for one Undo.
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
    to: MoveTarget;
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
  const needsName = to === "with_others" || to === "done";
  const name = needsName && withWhom !== undefined ? withWhomName(withWhom) : null;
  if (to === "with_others" && name === null) fields.withWhom = "missing";
  if (name !== null) {
    const problem = checkWithWhom(withWhom ?? "");
    if (problem) fields.withWhom = problem;
  }
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    if (task.last_change_id === changeId) return { ok: true, task: movedTaskOf(task) };
    if (task.state === "trashed" || task.state === to) {
      return { ok: false, code: "wrong_state" };
    }

    const fromCard = task.state === "unsorted";
    const chosenPlace = to === "with_others" || name !== null ? null : (placeId ?? task.place_id);
    if (to === "ready" && !chosenPlace)
      return { ok: false, code: "invalid", fields: { placeId: "missing" } };
    if (chosenPlace && chosenPlace !== task.place_id && !(await hasPlace(product, chosenPlace))) {
      return { ok: false, code: "place_not_found" };
    }

    if (to === "trashed") {
      await product
        .updateTable("tasks")
        .set({
          state: "trashed",
          state_before_trash: task.state,
          trashed_at: now,
          words_before_sort: fromCard ? task.words : null,
          note_before_sort: fromCard ? task.note : null,
          ...recordChange(changeId, now),
        })
        .where("id", "=", id)
        .execute();
      return {
        ok: true,
        task: { ...movedTaskOf(task), state: "trashed", trashedAt: now },
      };
    }

    const savedWords = line === null || line === "" ? task.words : line;
    const note = fromCard
      ? keepOriginal({ original: task.words, words: savedWords, note: task.note })
      : { ok: true as const, note: task.note };
    if (!note.ok) return { ok: false, code: "invalid", fields: { note: "too_long" } };

    const keepName = to === "done" && name === null ? task.with_whom : name;
    const keepDay = to === "done" && name === null ? task.handed_over_on : name ? today : null;
    const readySince = to === "ready" ? (task.ready_since ?? now) : null;

    await product
      .updateTable("tasks")
      .set({
        state: to,
        words: savedWords,
        note: note.note,
        place_id: to === "with_others" ? null : chosenPlace,
        ready_since: readySince,
        done_at: to === "done" ? now : null,
        with_whom: to === "with_others" || to === "done" ? keepName : null,
        handed_over_on: to === "with_others" || to === "done" ? keepDay : null,
        state_before_trash: null,
        trashed_at: null,
        words_before_sort: fromCard ? task.words : null,
        note_before_sort: fromCard ? task.note : null,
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
        placeId: to === "with_others" ? null : chosenPlace,
        readySince,
        withWhom: to === "with_others" || to === "done" ? keepName : null,
        handedOverOn: to === "with_others" || to === "done" ? keepDay : null,
        doneAt: to === "done" ? now : null,
        trashedAt: null,
      },
    };
  });
}
