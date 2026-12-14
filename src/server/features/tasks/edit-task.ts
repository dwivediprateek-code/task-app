import type { Kysely } from "kysely";
import { checkDates } from "../../../shared/dates.ts";
import { compareDays } from "../../../shared/day.ts";
import { oneLine } from "../../../shared/sort-card.ts";
import { noteLimit, wordsLimit } from "../../../shared/split-thought.ts";
import { countCharacters } from "../../../shared/text.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskState } from "../../db/tables.ts";
import { hasPlace } from "../places/index.ts";
import { findProject } from "../projects/index.ts";
import { lockTask, recordChange } from "./change.ts";
import { type TaskDetail, taskDetailFor } from "./get-task.ts";

export type EditFields = {
  words?: "missing" | "too_long";
  note?: "too_long";
  placeId?: "missing" | "not_allowed";
  projectId?: "not_allowed";
  dueOn?: "not_a_day" | "not_allowed";
  bringBackOn?: "not_a_day" | "not_future" | "after_due" | "not_allowed";
};

export type EditResult =
  | { ok: true; task: TaskDetail; droppedBringBackOn: string | null }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "project_not_found" }
  | { ok: false; code: "project_not_active" }
  | { ok: false; code: "came_back" }
  | { ok: false; code: "invalid"; fields: EditFields };

/**
 * AC-003.8, AC-004.11, AC-005.6 and AC-005.7: a details screen sends only the fields someone
 * changed. Two devices changing different fields both keep their work; the last save wins for the
 * same field. A day is checked against the one that will be saved beside it.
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
    projectId,
    dueOn,
    bringBackOn,
    openedAs,
    today,
  }: {
    id: string;
    changeId: string;
    words?: string;
    note?: string;
    placeId?: string | null;
    projectId?: string | null;
    dueOn?: string | null;
    bringBackOn?: string | null;
    openedAs?: TaskState;
    today: string;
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
    if (task.last_change_id === changeId) {
      return {
        ok: true,
        task: await taskDetailFor(product, task, today),
        droppedBringBackOn: null,
      };
    }
    // AC-005.12: it became a loose end while the screen had it open, so nothing is saved.
    if (openedAs !== undefined && openedAs !== "unsorted" && task.state === "unsorted") {
      return { ok: false, code: "came_back" };
    }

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

    if (projectId !== undefined) {
      if (task.state === "unsorted" || task.state === "trashed") {
        return { ok: false, code: "invalid", fields: { projectId: "not_allowed" } };
      }
      if (projectId !== null) {
        const project = await findProject(product, projectId);
        if (!project) return { ok: false, code: "project_not_found" };
        if (project.state !== "active") return { ok: false, code: "project_not_active" };
      }
    }

    // AC-005.6: a loose end and Trash have no due date; only Ready and Later wait for a day.
    if (dueOn !== undefined) {
      if (task.state === "unsorted" || task.state === "trashed") {
        fields.dueOn = "not_allowed";
      } else {
        const problem = checkDates({ dueOn, today }).dueOn;
        if (problem) fields.dueOn = problem;
      }
    }
    if (bringBackOn !== undefined) {
      if (task.state !== "ready" && task.state !== "later") {
        fields.bringBackOn = "not_allowed";
      } else {
        const problem = checkDates({
          dueOn: dueOn === undefined ? task.due_on : dueOn,
          bringBackOn,
          today,
        }).bringBackOn;
        if (problem) fields.bringBackOn = problem;
      }
    }
    if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

    // AC-005.7: a due date moved before a bring back day still ahead takes that day away.
    let droppedBringBackOn: string | null = null;
    if (
      dueOn !== undefined &&
      bringBackOn === undefined &&
      task.bring_back_on !== null &&
      compareDays(task.bring_back_on, today) > 0 &&
      dueOn !== null &&
      compareDays(dueOn, task.bring_back_on) < 0
    ) {
      droppedBringBackOn = task.bring_back_on;
    }

    if (
      words === undefined &&
      note === undefined &&
      placeId === undefined &&
      projectId === undefined &&
      dueOn === undefined &&
      bringBackOn === undefined
    ) {
      return {
        ok: true,
        task: await taskDetailFor(product, task, today),
        droppedBringBackOn: null,
      };
    }

    const saved = await product
      .updateTable("tasks")
      .set({
        ...(line === undefined ? {} : { words: line }),
        ...(note === undefined ? {} : { note }),
        ...(placeId === undefined ? {} : { place_id: placeId }),
        ...(projectId === undefined ? {} : { project_id: projectId }),
        ...(dueOn === undefined ? {} : { due_on: dueOn }),
        ...(bringBackOn === undefined ? {} : { bring_back_on: bringBackOn }),
        ...(droppedBringBackOn === null ? {} : { bring_back_on: null }),
        words_before_sort: null,
        note_before_sort: null,
        ...recordChange(changeId, now),
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirstOrThrow();
    return {
      ok: true,
      task: await taskDetailFor(product, saved, today),
      droppedBringBackOn,
    };
  });
}
