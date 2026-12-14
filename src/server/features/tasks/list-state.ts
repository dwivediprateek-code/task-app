import type { Kysely } from "kysely";
import { firstOfLastDays, localDay } from "../../../shared/day.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, ProjectRow, TaskRow } from "../../db/tables.ts";
import { projectsById, projectsIn } from "../projects/index.ts";
import { comingBackRows } from "./list-coming-back.ts";
import { laterProjectIds } from "./project-tasks.ts";

export type ListState = "with_others" | "later" | "done" | "trashed";

export type ListItem = {
  /** AC-004.10: Later, Done and Trash hold projects among their tasks. */
  kind: "task" | "project";
  id: string;
  /** The change that last touched it, so restore can tell if another device got there first. */
  lastChangeId: string | null;
  words: string;
  placeId: string | null;
  withWhom: string | null;
  handedOverOn: string | null;
  doneAt: string | null;
  trashedAt: string | null;
  daysLeft: number | null;
  projectId: string | null;
  projectName: string | null;
  /** AC-005.6: the dates it carries, so a list can say them. */
  dueOn: string | null;
  bringBackOn: string | null;
  /** AC-004.10: Trash took this task along with its project, so it can say so. */
  trashedWithProject: boolean;
};

const day = 24 * 60 * 60 * 1000;

async function rowsFor(product: Kysely<ProductTables>, state: ListState): Promise<TaskRow[]> {
  let query = product.selectFrom("tasks").selectAll().where("state", "=", state);
  if (state === "with_others") {
    query = query
      .orderBy("handed_over_on", "asc")
      .orderBy("created_at", "asc")
      .orderBy("id", "asc");
  } else if (state === "later") {
    query = query.orderBy("created_at", "desc").orderBy("id", "desc");
  }
  const rows = await query.execute();

  // AC-004.9: a Later project's tasks show only inside it, and count nowhere else.
  if (state === "with_others" || state === "later") {
    const hidden = await laterProjectIds(product);
    return rows.filter((row) => !row.project_id || !hidden.has(row.project_id));
  }
  return rows;
}

function keptByDate(rows: TaskRow[], state: ListState, now: Date, timeZone: string): TaskRow[] {
  if (state === "done") {
    const today = localDay(now.toISOString(), timeZone);
    const first = firstOfLastDays(today, 90);
    return rows.filter(
      (row) => row.done_at !== null && localDay(row.done_at.toISOString(), timeZone) >= first,
    );
  }
  if (state === "trashed") {
    return rows.filter(
      (row) => row.trashed_at !== null && now.getTime() - row.trashed_at.getTime() < 30 * day,
    );
  }
  return rows;
}

/** AC-004.8 and AC-004.10: finished projects stay for 90 days, trashed ones for 30. */
function keptProjects(
  rows: ProjectRow[],
  state: ListState,
  now: Date,
  timeZone: string,
): ProjectRow[] {
  if (state === "done") {
    const today = localDay(now.toISOString(), timeZone);
    const first = firstOfLastDays(today, 90);
    return rows.filter(
      (row) =>
        row.finished_at !== null && localDay(row.finished_at.toISOString(), timeZone) >= first,
    );
  }
  if (state === "trashed") {
    return rows.filter(
      (row) => row.trashed_at !== null && now.getTime() - row.trashed_at.getTime() < 30 * day,
    );
  }
  return rows;
}

/** The projects a list shows: Later its own, Done its finished ones, Trash its deleted ones. */
async function projectRowsFor(
  product: Kysely<ProductTables>,
  state: ListState,
  now: Date,
  timeZone: string,
): Promise<ProjectRow[]> {
  if (state === "later") return projectsIn(product, "later");
  if (state === "done")
    return keptProjects(await projectsIn(product, "finished"), state, now, timeZone);
  if (state === "trashed") {
    return keptProjects(await projectsIn(product, "trashed"), state, now, timeZone);
  }
  return [];
}

function itemOf(row: TaskRow, state: ListState, now: Date, projectName: string | null): ListItem {
  return {
    kind: "task",
    id: row.id,
    lastChangeId: row.last_change_id,
    words: row.words,
    placeId: row.place_id,
    withWhom: row.with_whom,
    handedOverOn: row.handed_over_on,
    doneAt: row.done_at?.toISOString() ?? null,
    trashedAt: row.trashed_at?.toISOString() ?? null,
    daysLeft:
      state === "trashed" && row.trashed_at
        ? Math.max(0, 30 - Math.floor((now.getTime() - row.trashed_at.getTime()) / day))
        : null,
    projectId: row.project_id,
    projectName,
    dueOn: row.due_on,
    bringBackOn: row.bring_back_on,
    trashedWithProject: row.trashed_with_project,
  };
}

function projectItemOf(project: ProjectRow, state: ListState, now: Date): ListItem {
  return {
    kind: "project",
    id: project.id,
    lastChangeId: project.last_change_id,
    // AC-004.8: a project's words are its name.
    words: project.name,
    placeId: null,
    withWhom: null,
    handedOverOn: null,
    doneAt: project.finished_at?.toISOString() ?? null,
    trashedAt: project.trashed_at?.toISOString() ?? null,
    daysLeft:
      state === "trashed" && project.trashed_at
        ? Math.max(0, 30 - Math.floor((now.getTime() - project.trashed_at.getTime()) / day))
        : null,
    projectId: null,
    projectName: null,
    dueOn: null,
    bringBackOn: null,
    trashedWithProject: false,
  };
}

/** AC-004.8 to AC-004.10: Later by caught moment, Done by done moment, Trash by trashed moment. */
function compareItems(
  a: { item: ListItem; moment: number },
  b: { item: ListItem; moment: number },
): number {
  const aMoment = a.moment;
  const bMoment = b.moment;
  if (aMoment !== bMoment) return bMoment - aMoment;
  // A project comes before its own tasks when they share a moment.
  if (a.item.kind === "project" && b.item.projectId === a.item.id) return -1;
  if (b.item.kind === "project" && a.item.projectId === b.item.id) return 1;
  return a.item.id < b.item.id ? 1 : a.item.id > b.item.id ? -1 : 0;
}

/** AC-003.4 to AC-003.7 and AC-004.8 to AC-004.10: one list, in the order its screen shows. */
export async function listState(
  withAccount: Database["withAccount"],
  accountId: string,
  state: ListState,
  now: Date,
  timeZone: string,
): Promise<ListItem[]> {
  return withAccount(accountId, async (product) => {
    const rows = keptByDate(await rowsFor(product, state), state, now, timeZone);
    const projects = await projectsById(
      product,
      rows.flatMap((row) => (row.project_id ? [row.project_id] : [])),
    );
    const projectRows = await projectRowsFor(product, state, now, timeZone);
    const projectNames = (row: TaskRow): string | null =>
      row.project_id ? (projects.get(row.project_id)?.name ?? null) : null;

    // With others keeps the query's own order: longest waiting first.
    if (state === "with_others") {
      return rows.map((row) => itemOf(row, state, now, projectNames(row)));
    }

    const entries = [
      ...rows.map((row) => ({
        item: itemOf(row, state, now, projectNames(row)),
        moment:
          state === "later"
            ? row.created_at.getTime()
            : state === "done"
              ? (row.done_at?.getTime() ?? 0)
              : (row.trashed_at?.getTime() ?? 0),
      })),
      ...projectRows.map((project) => ({
        item: projectItemOf(project, state, now),
        moment:
          state === "later"
            ? project.created_at.getTime()
            : state === "done"
              ? (project.finished_at?.getTime() ?? 0)
              : (project.trashed_at?.getTime() ?? 0),
      })),
    ];

    return entries.sort(compareItems).map((entry) => entry.item);
  });
}

export type Counts = {
  unsorted: number;
  withOthers: number;
  later: number;
  comingBack: number;
  done: number;
  trashed: number;
};

async function countRows(
  product: Kysely<ProductTables>,
  state: ListState,
  now: Date,
  timeZone: string,
): Promise<number> {
  const rows = keptByDate(await rowsFor(product, state), state, now, timeZone);
  return rows.length;
}

/** AC-003.9 and AC-004.8: counts use the same rows and cut-offs as the lists. */
export async function countStates(
  withAccount: Database["withAccount"],
  accountId: string,
  now: Date,
  timeZone: string,
  today: string,
): Promise<Counts> {
  return withAccount(accountId, async (product) => {
    const unsorted = Number(
      (
        await product
          .selectFrom("tasks")
          .select(({ fn }) => fn.countAll<string>().as("count"))
          .where("state", "=", "unsorted")
          .executeTakeFirst()
      )?.count ?? 0,
    );
    const withOthers = await countRows(product, "with_others", now, timeZone);
    const comingBack = (await comingBackRows(product, today)).length;
    const later = await countRows(product, "later", now, timeZone);
    const done = await countRows(product, "done", now, timeZone);
    const trashed = await countRows(product, "trashed", now, timeZone);

    return {
      unsorted,
      withOthers,
      comingBack,
      later: later + (await projectRowsFor(product, "later", now, timeZone)).length,
      done: done + (await projectRowsFor(product, "done", now, timeZone)).length,
      trashed: trashed + (await projectRowsFor(product, "trashed", now, timeZone)).length,
    };
  });
}
