import { type Kysely, sql } from "kysely";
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
  lastChangeId: string | null;
};

const section: Record<ProjectTask["state"], number> = {
  ready: 0,
  with_others: 1,
  later: 2,
  done: 3,
};

function moment(value: Date | null): number {
  return value?.getTime() ?? 0;
}

/** AC-004.3: Ready, then With others, then Later, then Done, each in the order its own list uses. */
function compareProjectTasks(a: TaskRow, b: TaskRow): number {
  const aState = a.state as ProjectTask["state"];
  const bState = b.state as ProjectTask["state"];
  if (section[aState] !== section[bState]) return section[aState] - section[bState];

  if (aState === "ready") {
    return compareReady(
      { id: a.id, readySince: a.ready_since?.toISOString() ?? "" },
      { id: b.id, readySince: b.ready_since?.toISOString() ?? "" },
    );
  }
  if (aState === "with_others") {
    const byDay = (a.handed_over_on ?? "").localeCompare(b.handed_over_on ?? "");
    if (byDay !== 0) return byDay;
  }
  if (aState === "later") {
    const byCaught = moment(b.created_at) - moment(a.created_at);
    if (byCaught !== 0) return byCaught;
    return b.id.localeCompare(a.id);
  }
  const byDone = moment(b.done_at) - moment(a.done_at);
  if (byDone !== 0) return byDone;
  return b.id.localeCompare(a.id);
}

function projectTaskOf(row: TaskRow): ProjectTask | null {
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
    lastChangeId: row.last_change_id,
  };
}

/** A project's tasks, without Trash, in the order its page shows them. */
export async function projectTasks(
  product: Kysely<ProductTables>,
  projectId: string,
): Promise<ProjectTask[]> {
  const rows = await product
    .selectFrom("tasks")
    .selectAll()
    .where("project_id", "=", projectId)
    .where("state", "!=", "trashed")
    .execute();

  return rows.sort(compareProjectTasks).flatMap((row) => {
    const task = projectTaskOf(row);
    return task ? [task] : [];
  });
}

export type ProjectCounts = { ready: number; withOthers: number };

/**
 * AC-004.5: what the Projects list needs, for many projects in one query. Tasks of a Later
 * project aren't here, because that list only asks about active ones.
 */
export async function countProjectTasks(
  product: Kysely<ProductTables>,
  projectIds: readonly string[],
): Promise<Map<string, ProjectCounts>> {
  const counts = new Map<string, ProjectCounts>();
  if (projectIds.length === 0) return counts;
  const rows = await product
    .selectFrom("tasks")
    .select(({ fn }) => ["project_id", "state", fn.countAll<string>().as("count")])
    .where("project_id", "in", [...projectIds])
    .where("state", "in", ["ready", "with_others"])
    .groupBy(["project_id", "state"])
    .execute();

  for (const row of rows) {
    if (!row.project_id) continue;
    const entry = counts.get(row.project_id) ?? { ready: 0, withOthers: 0 };
    if (row.state === "ready") entry.ready = Number(row.count);
    else entry.withOthers = Number(row.count);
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

/** AC-004.10: the trashed projects the purge may delete for good, oldest first. */
export async function purgeProjects(product: Kysely<ProductTables>, cutoff: Date): Promise<number> {
  const gone = await product
    .deleteFrom("projects")
    .where(
      "id",
      "in",
      product
        .selectFrom("projects")
        .select("id")
        .where("state", "=", "trashed")
        .where("trashed_at", "<=", cutoff)
        .orderBy("trashed_at", "asc")
        .limit(500),
    )
    .executeTakeFirst();
  return Number(gone.numDeletedRows);
}
