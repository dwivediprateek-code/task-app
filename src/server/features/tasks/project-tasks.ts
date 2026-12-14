import { type Kysely, sql } from "kysely";
import { isComingBack } from "../../../shared/dates.ts";
import { compareReady } from "../../../shared/ready.ts";
import type { ProductTables, TaskRow } from "../../db/tables.ts";

/** A task as a project's page shows it. Notes load only when one task is opened (AC-001.5). */
export type ProjectTask = {
  id: string;
  words: string;
  state: "ready" | "with_others" | "later" | "done";
  placeId: string | null;
  withWhom: string | null;
  handedOverOn: string | null;
  readySince: string | null;
  doneAt: string | null;
  dueOn: string | null;
  bringBackOn: string | null;
  /** AC-005.9: this is the group its page shows it in; a task waiting for a day sits there. */
  group: "ready" | "with_others" | "coming_back" | "later" | "done";
  lastChangeId: string | null;
};

const section: Record<ProjectTask["group"], number> = {
  ready: 0,
  with_others: 1,
  coming_back: 2,
  later: 3,
  done: 4,
};

function moment(value: Date | null): number {
  return value?.getTime() ?? 0;
}

function groupOf(row: TaskRow, today: string): ProjectTask["group"] {
  if (row.state === "ready" || row.state === "later") {
    if (isComingBack({ state: row.state, bringBackOn: row.bring_back_on }, today)) {
      return "coming_back";
    }
  }
  return row.state as ProjectTask["group"];
}

/**
 * AC-004.3 and AC-005.9: Ready, With others, Coming back, Later, then Done, each in the order its
 * own list uses. A task waiting for a day shows once, under Coming back.
 */
function compareProjectTasks(a: TaskRow, b: TaskRow, today: string): number {
  const aGroup = groupOf(a, today);
  const bGroup = groupOf(b, today);
  if (section[aGroup] !== section[bGroup]) return section[aGroup] - section[bGroup];

  if (aGroup === "coming_back") {
    const byDay = (a.bring_back_on ?? "").localeCompare(b.bring_back_on ?? "");
    if (byDay !== 0) return byDay;
    if (a.due_on !== b.due_on) {
      if (a.due_on === null) return 1;
      if (b.due_on === null) return -1;
      return a.due_on < b.due_on ? -1 : 1;
    }
  }
  if (aGroup === "ready") {
    return compareReady(
      { id: a.id, readySince: a.ready_since?.toISOString() ?? "", dueOn: a.due_on },
      { id: b.id, readySince: b.ready_since?.toISOString() ?? "", dueOn: b.due_on },
    );
  }
  if (aGroup === "with_others") {
    const byDay = (a.handed_over_on ?? "").localeCompare(b.handed_over_on ?? "");
    if (byDay !== 0) return byDay;
  }
  if (aGroup === "later") {
    const byCaught = moment(b.created_at) - moment(a.created_at);
    if (byCaught !== 0) return byCaught;
    return b.id.localeCompare(a.id);
  }
  const byDone = moment(b.done_at) - moment(a.done_at);
  if (byDone !== 0) return byDone;
  return b.id.localeCompare(a.id);
}

function projectTaskOf(row: TaskRow, today: string): ProjectTask | null {
  if (row.state === "unsorted" || row.state === "trashed") return null;
  return {
    id: row.id,
    words: row.words,
    state: row.state,
    placeId: row.place_id,
    withWhom: row.with_whom,
    handedOverOn: row.handed_over_on,
    readySince: row.ready_since?.toISOString() ?? null,
    doneAt: row.done_at?.toISOString() ?? null,
    dueOn: row.due_on,
    bringBackOn: row.bring_back_on,
    group: groupOf(row, today),
    lastChangeId: row.last_change_id,
  };
}

/** A project's tasks, without Trash, in the order its page shows them. */
export async function projectTasks(
  product: Kysely<ProductTables>,
  projectId: string,
  today: string,
): Promise<ProjectTask[]> {
  const rows = await product
    .selectFrom("tasks")
    .selectAll()
    .where("project_id", "=", projectId)
    .where("state", "!=", "trashed")
    .execute();

  return rows
    .sort((a, b) => compareProjectTasks(a, b, today))
    .flatMap((row) => {
      const task = projectTaskOf(row, today);
      return task ? [task] : [];
    });
}

export type ProjectCounts = { ready: number; withOthers: number; comingBack: number };

/**
 * AC-004.5 and AC-005.9: what the Projects list needs, for many projects in one query. Ready
 * leaves out tasks waiting for a day, and those are counted as coming back instead.
 */
export async function countProjectTasks(
  product: Kysely<ProductTables>,
  projectIds: readonly string[],
  today: string,
): Promise<Map<string, ProjectCounts>> {
  const counts = new Map<string, ProjectCounts>();
  if (projectIds.length === 0) return counts;
  const rows = await product
    .selectFrom("tasks")
    .select(["project_id", "state", "bring_back_on"])
    .where("project_id", "in", [...projectIds])
    .where("state", "in", ["ready", "with_others", "later"])
    .execute();

  for (const row of rows) {
    if (!row.project_id) continue;
    const entry = counts.get(row.project_id) ?? { ready: 0, withOthers: 0, comingBack: 0 };
    if (isComingBack({ state: row.state, bringBackOn: row.bring_back_on }, today)) {
      entry.comingBack += 1;
    } else if (row.state === "ready") {
      entry.ready += 1;
    } else if (row.state === "with_others") {
      entry.withOthers += 1;
    }
    counts.set(row.project_id, entry);
  }
  return counts;
}

/** AC-004.9: the projects in Later, whose tasks Ready, With others and Later leave out. */
export async function laterProjectIds(product: Kysely<ProductTables>): Promise<Set<string>> {
  const rows = await product
    .selectFrom("projects")
    .select("id")
    .where("state", "=", "later")
    .execute();
  return new Set(rows.map((row) => row.id));
}

/** R-007: Ready, With others and Later are what a finish or a delete asks about. */
const unfinishedStates = ["ready", "with_others", "later"] as const;

/** AC-004.8: how many tasks finishing or keeping would touch. */
export async function countUnfinishedProjectTasks(
  product: Kysely<ProductTables>,
  projectId: string,
): Promise<number> {
  const row = await product
    .selectFrom("tasks")
    .select(({ fn }) => fn.countAll<string>().as("count"))
    .where("project_id", "=", projectId)
    .where("state", "in", [...unfinishedStates])
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

/** AC-004.8 "Mark them all done": they keep their place, name and day, as a tick does. */
export async function finishProjectTasks(
  product: Kysely<ProductTables>,
  projectId: string,
  changeId: string,
  now: Date,
): Promise<void> {
  await product
    .updateTable("tasks")
    .set({
      state: "done",
      done_at: now,
      words_before_sort: null,
      note_before_sort: null,
      last_change_id: changeId,
      updated_at: now,
    })
    .where("project_id", "=", projectId)
    .where("state", "in", [...unfinishedStates])
    .execute();
}

/** AC-004.8 "Keep them without a project": they stay exactly where they are otherwise. */
export async function releaseProjectTasks(
  product: Kysely<ProductTables>,
  projectId: string,
  changeId: string,
  now: Date,
): Promise<void> {
  await product
    .updateTable("tasks")
    .set({
      project_id: null,
      words_before_sort: null,
      note_before_sort: null,
      last_change_id: changeId,
      updated_at: now,
    })
    .where("project_id", "=", projectId)
    .where("state", "in", [...unfinishedStates])
    .execute();
}

/** AC-004.10: how many tasks a delete would take, and how many of those are done. */
export async function countProjectTasksForTrash(
  product: Kysely<ProductTables>,
  projectId: string,
): Promise<{ tasks: number; done: number }> {
  const rows = await product
    .selectFrom("tasks")
    .select("state")
    .where("project_id", "=", projectId)
    .where("state", "!=", "trashed")
    .execute();
  return {
    tasks: rows.length,
    done: rows.filter((row) => row.state === "done").length,
  };
}

/** AC-004.10 "Delete them too": they go to Trash and remember where they were. */
export async function trashProjectTasks(
  product: Kysely<ProductTables>,
  projectId: string,
  changeId: string,
  now: Date,
): Promise<void> {
  await product
    .updateTable("tasks")
    .set({
      state: "trashed",
      state_before_trash: sql`state`,
      trashed_at: now,
      trashed_with_project: true,
      words_before_sort: null,
      note_before_sort: null,
      last_change_id: changeId,
      updated_at: now,
    })
    .where("project_id", "=", projectId)
    .where("state", "!=", "trashed")
    .execute();
}

/** AC-004.10 "Keep them": they stay as they are, without a project. */
export async function keepProjectTasksOut(
  product: Kysely<ProductTables>,
  projectId: string,
  changeId: string,
  now: Date,
): Promise<void> {
  await product
    .updateTable("tasks")
    .set({
      project_id: null,
      words_before_sort: null,
      note_before_sort: null,
      last_change_id: changeId,
      updated_at: now,
    })
    .where("project_id", "=", projectId)
    .where("state", "!=", "trashed")
    .execute();
}

/**
 * AC-004.10: the tasks deleted with the project come back to where they were, and forget the flag.
 * A Ready one whose place is gone goes anywhere; the answer says how many did.
 */
export async function restoreProjectTasks(
  product: Kysely<ProductTables>,
  projectId: string,
  changeId: string,
  now: Date,
): Promise<number> {
  const flagged = await product
    .selectFrom("tasks")
    .select(["id", "state_before_trash", "place_id"])
    .where("project_id", "=", projectId)
    .where("trashed_with_project", "=", true)
    .execute();
  if (flagged.length === 0) return 0;

  const readyPlaceIds = flagged.flatMap((task) =>
    task.state_before_trash === "ready" && task.place_id ? [task.place_id] : [],
  );
  const places = readyPlaceIds.length
    ? await product.selectFrom("places").select("id").where("id", "in", readyPlaceIds).execute()
    : [];
  const known = new Set(places.map((place) => place.id));
  const lostPlace = flagged.filter(
    (task) =>
      task.state_before_trash === "ready" && (task.place_id === null || !known.has(task.place_id)),
  );

  if (lostPlace.length > 0) {
    const anywhere = await product
      .selectFrom("places")
      .select("id")
      .where("is_anywhere", "=", true)
      .orderBy("position", "asc")
      .limit(1)
      .executeTakeFirst();
    if (anywhere) {
      await product
        .updateTable("tasks")
        .set({ place_id: anywhere.id, updated_at: now })
        .where(
          "id",
          "in",
          lostPlace.map((task) => task.id),
        )
        .execute();
    }
  }

  await product
    .updateTable("tasks")
    .set({
      state: sql`coalesce(state_before_trash, 'trashed')`,
      state_before_trash: null,
      trashed_at: null,
      trashed_with_project: false,
      ready_since: sql`case when state_before_trash = 'ready' then coalesce(ready_since, ${now}) else null end`,
      done_at: sql`case when state_before_trash = 'done' then coalesce(done_at, ${now}) else null end`,
      words_before_sort: null,
      note_before_sort: null,
      last_change_id: changeId,
      updated_at: now,
    })
    .where("project_id", "=", projectId)
    .where("trashed_with_project", "=", true)
    .execute();

  return lostPlace.length;
}
