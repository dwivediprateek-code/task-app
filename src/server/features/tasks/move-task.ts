import type { Kysely } from "kysely";
import { checkDates, isComingBack } from "../../../shared/dates.ts";
import { compareDays } from "../../../shared/day.ts";
import { keepOriginal, oneLine } from "../../../shared/sort-card.ts";
import { wordsLimit } from "../../../shared/split-thought.ts";
import { countCharacters } from "../../../shared/text.ts";
import { checkWithWhom, withWhomName } from "../../../shared/with-whom.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskState } from "../../db/tables.ts";
import { hasPlace } from "../places/index.ts";
import { findProject, type ProjectNameAndState } from "../projects/index.ts";
import { recordFirstWeek } from "../resets/index.ts";
import {
  type CardProject,
  cardProjectNameProblem,
  removeCardProject,
  resolveCardProject,
} from "./card-project.ts";
import { lockTask, recordChange } from "./change.ts";
import { settleProject } from "./settle-project.ts";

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
  projectId: string | null;
  projectName: string | null;
  dueOn: string | null;
  bringBackOn: string | null;
};

export type MoveFields = {
  words?: "missing" | "too_long";
  placeId?: "missing";
  withWhom?: "missing" | "too_long";
  note?: "too_long";
  projectName?: "missing" | "too_long";
  dueOn?: "not_a_day";
  bringBackOn?: "not_a_day" | "not_future" | "after_due" | "not_allowed";
};

export type MoveResult =
  | {
      ok: true;
      task: MovedTask;
      hiddenIn: string | null;
      leftProject: string | null;
      /** AC-005.8: a bring back day taken away by moving to Ready or to someone. */
      droppedBringBackOn: string | null;
    }
  | { ok: false; code: "not_found" }
  | { ok: false; code: "place_not_found" }
  | { ok: false; code: "project_not_found" }
  | { ok: false; code: "project_not_active" }
  | { ok: false; code: "wrong_state" }
  | { ok: false; code: "came_back" }
  | { ok: false; code: "invalid"; fields: MoveFields };

export function movedTaskOf(
  task: {
    id: string;
    state: TaskState;
    words: string;
    place_id: string | null;
    ready_since: Date | null;
    with_whom: string | null;
    handed_over_on: string | null;
    done_at: Date | null;
    trashed_at: Date | null;
    project_id: string | null;
    due_on: string | null;
    bring_back_on: string | null;
  },
  project?: ProjectNameAndState,
): MovedTask {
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
    projectId: task.project_id,
    projectName: task.project_id ? (project?.name ?? null) : null,
    dueOn: task.due_on,
    bringBackOn: task.bring_back_on,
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
    project,
    dueOn,
    bringBackOn,
    openedAs,
  }: {
    id: string;
    changeId: string;
    to: MoveTarget;
    openedAs?: TaskState;
    words?: string;
    placeId?: string;
    withWhom?: string;
    today: string;
    project?: CardProject;
    dueOn?: string | null;
    bringBackOn?: string | null;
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
  const projectNameProblem = cardProjectNameProblem(project);
  if (projectNameProblem) fields.projectName = projectNameProblem;
  if (Object.keys(fields).length > 0) return { ok: false, code: "invalid", fields };

  return withAccount(accountId, async (product: Kysely<ProductTables>) => {
    const task = await lockTask(product, id);
    if (!task) return { ok: false, code: "not_found" };
    // AC-005.12: it became a loose end while the screen had it open, so nothing is saved.
    if (openedAs !== undefined && openedAs !== "unsorted" && task.state === "unsorted") {
      return { ok: false, code: "came_back" };
    }
    const currentProject = task.project_id ? await findProject(product, task.project_id) : null;
    const projectOf = currentProject
      ? { name: currentProject.name, state: currentProject.state }
      : undefined;
    if (task.last_change_id === changeId) {
      // AC-004.4: a retried card action may now join another project, or none.
      if (project && (task.state === "later" || task.state === "done")) {
        const resolved = await resolveCardProject(product, accountId, { project, changeId, now });
        if (!resolved.ok) return { ok: false, code: resolved.code };
        const previousProjectId = task.project_id;
        const saved = await product
          .updateTable("tasks")
          .set({ project_id: resolved.projectId, updated_at: now })
          .where("id", "=", id)
          .returningAll()
          .executeTakeFirstOrThrow();
        if (previousProjectId && previousProjectId !== resolved.projectId) {
          await removeCardProject(product, previousProjectId, changeId);
        }
        // The repeat answers the same as the first attempt, project name and all (AC-004.4).
        return {
          ok: true,
          task: movedTaskOf(
            saved,
            resolved.projectId && resolved.projectName
              ? { name: resolved.projectName, state: "active" }
              : undefined,
          ),
          hiddenIn: null,
          leftProject: null,
          droppedBringBackOn: null,
        };
      }
      return {
        ok: true,
        task: movedTaskOf(task, projectOf),
        hiddenIn: null,
        leftProject: null,
        droppedBringBackOn: null,
      };
    }
    if (task.state === "trashed" || task.state === to) {
      return { ok: false, code: "wrong_state" };
    }
    const fromCard = task.state === "unsorted";
    // AC-005.2: a card carries dates only for a loose end, and Delete ignores them.
    const keepsDates = fromCard && to !== "trashed";
    if (keepsDates) {
      const dates = checkDates({ dueOn: dueOn ?? null, bringBackOn: bringBackOn ?? null, today });
      if (Object.keys(dates).length > 0) return { ok: false, code: "invalid", fields: dates };
      const handedToSomeone = to === "with_others" || (to === "done" && name !== null);
      if (handedToSomeone && bringBackOn !== null && bringBackOn !== undefined) {
        return { ok: false, code: "invalid", fields: { bringBackOn: "not_allowed" } };
      }
    }

    // AC-004.4: a card's quick buttons can join or make a project; Delete ignores it.
    let joined: { id: string; name: string } | null = null;
    if (project && fromCard && to !== "trashed") {
      const resolved = await resolveCardProject(product, accountId, { project, changeId, now });
      if (!resolved.ok) return { ok: false, code: resolved.code };
      if (resolved.projectId && resolved.projectName) {
        joined = { id: resolved.projectId, name: resolved.projectName };
      }
    }

    // R-007: a task in Trash keeps its project; every other state change settles the link.
    const settle =
      to === "trashed" || !currentProject
        ? { projectId: task.project_id, hiddenIn: null, leftProject: null }
        : settleProject({
            project: {
              id: currentProject.id,
              name: currentProject.name,
              state: currentProject.state,
            },
            to,
          });

    const chosenPlace = to === "with_others" ? null : (placeId ?? task.place_id);
    if (to === "ready" && !chosenPlace)
      return { ok: false, code: "invalid", fields: { placeId: "missing" } };
    if (chosenPlace && chosenPlace !== task.place_id && !(await hasPlace(product, chosenPlace))) {
      return { ok: false, code: "place_not_found" };
    }

    if (to === "trashed") {
      // AC-006.10: deleting from the card counts as sorting too.
      if (fromCard) await recordFirstWeek(product, accountId, today);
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
        task: { ...movedTaskOf(task, projectOf), state: "trashed", trashedAt: now },
        hiddenIn: null,
        leftProject: null,
        droppedBringBackOn: null,
      };
    }

    const savedWords = line === null || line === "" ? task.words : line;
    const note = fromCard
      ? keepOriginal({ original: task.words, words: savedWords, note: task.note })
      : { ok: true as const, note: task.note };
    if (!note.ok) return { ok: false, code: "invalid", fields: { note: "too_long" } };
    // AC-006.10: every card button sorts, so a move from Unsorted starts the first week.
    if (fromCard) await recordFirstWeek(product, accountId, today);

    // AC-005.8: Ready now, and with someone, are not "coming back", so an ahead day is dropped.
    // Later keeps a day only while it is ahead; an old one would return it at once.
    const movingNow = to === "ready" || to === "with_others";
    const droppedBringBackOn =
      !keepsDates &&
      movingNow &&
      task.bring_back_on !== null &&
      compareDays(task.bring_back_on, today) > 0
        ? task.bring_back_on
        : null;
    const keptBringBackOn = keepsDates
      ? (bringBackOn ?? null)
      : movingNow
        ? null
        : to === "later"
          ? isComingBack({ state: "later", bringBackOn: task.bring_back_on }, today)
            ? task.bring_back_on
            : null
          : task.bring_back_on;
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
        project_id: joined ? joined.id : settle.projectId,
        ...(keepsDates
          ? { due_on: dueOn ?? null, bring_back_on: bringBackOn ?? null }
          : { bring_back_on: keptBringBackOn }),
        // AC-006.7: putting something in Later counts as looking at it today.
        ...(to === "later" ? { last_looked_at: now } : {}),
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
        projectId: joined ? joined.id : settle.projectId,
        projectName: joined
          ? joined.name
          : settle.projectId
            ? (currentProject?.name ?? null)
            : null,
        dueOn: keepsDates ? (dueOn ?? null) : task.due_on,
        bringBackOn: keepsDates ? (bringBackOn ?? null) : keptBringBackOn,
      },
      hiddenIn: settle.hiddenIn,
      leftProject: settle.leftProject,
      droppedBringBackOn,
    };
  });
}
