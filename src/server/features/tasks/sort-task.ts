import type { Kysely } from "kysely";
import { checkDates } from "../../../shared/dates.ts";
import { keepOriginal, oneLine } from "../../../shared/sort-card.ts";
import { wordsLimit } from "../../../shared/split-thought.ts";
import { countCharacters } from "../../../shared/text.ts";
import { checkWithWhom, withWhomName } from "../../../shared/with-whom.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables } from "../../db/tables.ts";
import { hasPlace } from "../places/index.ts";
import { recordFirstWeek } from "../resets/index.ts";
import {
  type CardProject,
  cardProjectNameProblem,
  removeCardProject,
  resolveCardProject,
} from "./card-project.ts";
import { lockTask, recordChange } from "./change.ts";

export type SortedReady = {
  id: string;
  words: string;
  placeId: string;
  readySince: Date;
  projectId: string | null;
  projectName: string | null;
  dueOn: string | null;
  bringBackOn: string | null;
};

export type SortedWithOthers = {
  state: "with_others";
  id: string;
  words: string;
  placeId: null;
  readySince: null;
  withWhom: string;
  handedOverOn: string;
  projectId: string | null;
  projectName: string | null;
  dueOn: string | null;
  bringBackOn: string | null;
};

export type SortFields = {
  words?: "missing" | "too_long";
  placeId?: "missing";
  withWhom?: "missing" | "too_long";
  note?: "too_long";
  projectName?: "missing" | "too_long";
  dueOn?: "not_a_day";
  bringBackOn?: "not_a_day" | "not_future" | "after_due" | "not_allowed";
};

export type SortResult =
  | { ok: true; task: SortedReady | SortedWithOthers }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "already_sorted" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "project_not_found" }
  | { ok: false; code: "project_not_active" }
  | { ok: false; code: "invalid"; fields: SortFields };

/**
 * R-005 and AC-002.1 to AC-002.3 and AC-003.1: one change of state, all or nothing. Exactly one
 * of a place or a name goes out. A repeat with the same change ID applies what it was sent,
 * starting from the copy kept before the first sort.
 */
export async function sortTask(
  withAccount: Database["withAccount"],
  accountId: string,
  {
    id,
    changeId,
    words,
    placeId,
    withWhom,
    today,
    project,
    dueOn,
    bringBackOn,
  }: {
    id: string;
    changeId: string;
    words: string;
    placeId?: string;
    withWhom?: string;
    today: string;
    project?: CardProject;
    dueOn?: string | null;
    bringBackOn?: string | null;
  },
  now: Date,
): Promise<SortResult> {
  const fields: SortFields = {};
  const line = oneLine(words);
  const size = countCharacters(line);
  if (line === "") fields.words = "missing";
  else if (size > wordsLimit) fields.words = "too_long";
  const name = withWhom === undefined ? null : withWhomName(withWhom);
  if (name === null && !placeId) fields.placeId = "missing";
  if (name !== null) {
    const problem = checkWithWhom(withWhom ?? "");
    if (problem) fields.withWhom = problem;
  }
  const projectNameProblem = cardProjectNameProblem(project);
  if (projectNameProblem) fields.projectName = projectNameProblem;
  // AC-005.7: the card refuses the same days as the task page. Someone else never has a bring back.
  Object.assign(
    fields,
    checkDates({ dueOn: dueOn ?? null, bringBackOn: bringBackOn ?? null, today }),
  );
  if (name !== null && bringBackOn !== null && bringBackOn !== undefined) {
    fields.bringBackOn = "not_allowed";
  }
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    if (name === null && !(await hasPlace(product, placeId as string))) {
      return { ok: false, code: "place_not_found" };
    }

    const repeated =
      (task.state === "ready" || task.state === "with_others") && task.last_change_id === changeId;
    if (task.state !== "unsorted" && !repeated) {
      return { ok: false, code: "already_sorted" };
    }

    const previousProjectId = task.project_id;
    let projectId: string | null = null;
    let projectName: string | null = null;
    if (project) {
      const resolved = await resolveCardProject(product, accountId, { project, changeId, now });
      if (!resolved.ok) return { ok: false, code: resolved.code };
      projectId = resolved.projectId;
      projectName = resolved.projectName;
    }

    const original = repeated ? (task.words_before_sort ?? task.words) : task.words;
    const oldNote = repeated ? (task.note_before_sort ?? task.note) : task.note;
    const kept = keepOriginal({ original, words, note: oldNote });
    if (!kept.ok) return { ok: false, code: "invalid", fields: { note: "too_long" } };
    // AC-006.10: all four card buttons count as sorting, so this is the week the first one was
    // sorted in, saved in the same transaction as the card.
    await recordFirstWeek(product, accountId, today);

    const savedWords = oneLine(words);
    if (name !== null) {
      const handedOverOn = repeated ? (task.handed_over_on ?? today) : today;
      await product
        .updateTable("tasks")
        .set({
          state: "with_others",
          words: savedWords,
          note: kept.note,
          place_id: null,
          ready_since: null,
          done_at: null,
          with_whom: name,
          handed_over_on: handedOverOn,
          due_on: dueOn ?? null,
          bring_back_on: null,
          words_before_sort: original,
          note_before_sort: oldNote,
          project_id: projectId,
          ...recordChange(changeId, now),
        })
        .where("id", "=", id)
        .execute();
      // AC-004.4: a retry with another project, or none, takes the one this card made back out.
      if (repeated && previousProjectId && previousProjectId !== projectId) {
        await removeCardProject(product, previousProjectId, changeId);
      }
      return {
        ok: true,
        task: {
          state: "with_others",
          id,
          words: savedWords,
          placeId: null,
          readySince: null,
          withWhom: name,
          handedOverOn,
          projectId,
          projectName,
          dueOn: dueOn ?? null,
          bringBackOn: null,
        },
      };
    }

    const readySince = repeated ? (task.ready_since ?? now) : now;
    await product
      .updateTable("tasks")
      .set({
        state: "ready",
        words: savedWords,
        note: kept.note,
        place_id: placeId,
        ready_since: readySince,
        done_at: null,
        with_whom: null,
        handed_over_on: null,
        due_on: dueOn ?? null,
        bring_back_on: bringBackOn ?? null,
        words_before_sort: original,
        note_before_sort: oldNote,
        project_id: projectId,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .execute();

    if (repeated && previousProjectId && previousProjectId !== projectId) {
      await removeCardProject(product, previousProjectId, changeId);
    }
    return {
      ok: true,
      task: {
        id,
        words: savedWords,
        placeId: placeId as string,
        readySince,
        projectId,
        projectName,
        dueOn: dueOn ?? null,
        bringBackOn: bringBackOn ?? null,
      },
    };
  });
}
