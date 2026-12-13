import type { Kysely } from "kysely";
import { firstOfLastDays, localDay } from "../../../shared/day.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, TaskRow } from "../../db/tables.ts";
import { projectsById } from "../projects/index.ts";
import { laterProjectIds } from "./project-tasks.ts";

export type ListState = "with_others" | "later" | "done" | "trashed";

export type ListItem = {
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
  /** The project it is in, and its name, so a list can mark it (AC-004.11). */
  projectId: string | null;
  projectName: string | null;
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

function itemOf(row: TaskRow, state: ListState, now: Date, projectName: string | null): ListItem {
  return {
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
  };
}

/** AC-003.4 to AC-003.7: one list, in the order its screen shows. */
export async function listState(
  withAccount: Database["withAccount"],
  accountId: string,
  state: ListState,
  now: Date,
  timeZone: string,
): Promise<ListItem[]> {
  return withAccount(accountId, async (product) => {
    const rows = keptByDate(await rowsFor(product, state), state, now, timeZone);
    if (state === "done")
      rows.sort((a, b) => {
        const byMoment = (b.done_at?.getTime() ?? 0) - (a.done_at?.getTime() ?? 0);
        return byMoment !== 0 ? byMoment : b.id.localeCompare(a.id);
      });
    if (state === "trashed")
      rows.sort((a, b) => {
        const byMoment = (b.trashed_at?.getTime() ?? 0) - (a.trashed_at?.getTime() ?? 0);
        return byMoment !== 0 ? byMoment : b.id.localeCompare(a.id);
      });
    const projects = await projectsById(
      product,
      rows.flatMap((row) => (row.project_id ? [row.project_id] : [])),
    );
    return rows.map((row) =>
      itemOf(row, state, now, row.project_id ? (projects.get(row.project_id)?.name ?? null) : null),
    );
  });
}

export type Counts = {
  unsorted: number;
  withOthers: number;
  later: number;
  done: number;
  trashed: number;
};

/** AC-003.9: counts use the same cut-offs as the lists. */
export async function countStates(
  withAccount: Database["withAccount"],
  accountId: string,
  now: Date,
  timeZone: string,
): Promise<Counts> {
  return withAccount(accountId, async (product) => {
    let unsorted = 0;
    const withOthers = (await rowsFor(product, "with_others")).length;
    const later = (await rowsFor(product, "later")).length;
    const done = keptByDate(await rowsFor(product, "done"), "done", now, timeZone).length;
    const trashed = keptByDate(await rowsFor(product, "trashed"), "trashed", now, timeZone).length;
    unsorted = Number(
      (
        await product
          .selectFrom("tasks")
          .select(({ fn }) => fn.countAll<string>().as("count"))
          .where("state", "=", "unsorted")
          .executeTakeFirst()
      )?.count ?? 0,
    );
    return { unsorted, withOthers, later, done, trashed };
  });
}
