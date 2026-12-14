import type { Kysely } from "kysely";
import { addDays, localDay } from "../../../shared/day.ts";
import {
  chooseLater,
  groupTwoWeeks,
  type TwoWeeks,
  type WeekTask,
  type WeekTaskState,
} from "../../../shared/reset-steps.ts";
import type { ProductTables, ProjectRow, TaskRow } from "../../db/tables.ts";
import { laterProjectsNotLookedAt, projectsById } from "../projects/index.ts";
import { laterProjectIds } from "./project-tasks.ts";

/**
 * R-010: what each reset step shows. Every query keeps the lists' own rules: a task in a Later
 * project appears nowhere, and the same edges (7 days) apply everywhere.
 */

/** Something step 5 asks about, kept whole so the view can say what it is. */
export type ResetSource =
  | { kind: "task"; task: TaskRow }
  | { kind: "project"; project: ProjectRow };

/** The rows behind a reset's chosen items, in one query, so a step never asks once per item. */
export async function taskRowsById(
  product: Kysely<ProductTables>,
  ids: readonly string[],
): Promise<Map<string, TaskRow>> {
  if (ids.length === 0) return new Map();
  const rows = await product
    .selectFrom("tasks")
    .selectAll()
    .where("id", "in", [...ids])
    .execute();
  return new Map(rows.map((row) => [row.id, row]));
}

/** AC-006.3: loose ends in the order sorting shows them. */
export async function looseEndRows(product: Kysely<ProductTables>): Promise<TaskRow[]> {
  return product
    .selectFrom("tasks")
    .selectAll()
    .where("state", "=", "unsorted")
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .execute();
}

/** AC-006.4: last week's done tasks, overdue, and what is due or coming back in the next 7 days. */
export async function twoWeekRows(
  product: Kysely<ProductTables>,
  today: string,
  timeZone: string,
): Promise<TwoWeeks> {
  const rows = await product
    .selectFrom("tasks")
    .selectAll()
    .where("state", "in", ["ready", "with_others", "later", "done"])
    .execute();
  const hidden = await laterProjectIds(product);
  const visible = rows.filter((row) => !row.project_id || !hidden.has(row.project_id));
  const projects = await projectsById(
    product,
    visible.flatMap((row) => (row.project_id ? [row.project_id] : [])),
  );

  const weekTasks = visible.map((row): Omit<WeekTask, "day"> => {
    const doneOn =
      row.state === "done" && row.done_at ? localDay(row.done_at.toISOString(), timeZone) : null;
    return {
      id: row.id,
      words: row.words,
      state: row.state as WeekTaskState,
      withWhom: row.with_whom,
      projectName: row.project_id ? (projects.get(row.project_id)?.name ?? null) : null,
      dueOn: row.due_on,
      bringBackOn: row.bring_back_on,
      doneOn,
    };
  });
  return groupTwoWeeks(weekTasks, today);
}

/** AC-006.6: tasks handed over 7 or more days ago, longest waiting first. */
export async function chaseRows(product: Kysely<ProductTables>, today: string): Promise<TaskRow[]> {
  const firstChased = addDays(today, -7);
  const rows = await product
    .selectFrom("tasks")
    .selectAll()
    .where("state", "=", "with_others")
    .where("handed_over_on", "<=", firstChased)
    .orderBy("handed_over_on", "asc")
    .orderBy("created_at", "asc")
    .orderBy("id", "asc")
    .execute();
  if (rows.length === 0) return rows;
  const hidden = await laterProjectIds(product);
  return rows.filter((row) => !row.project_id || !hidden.has(row.project_id));
}

/**
 * AC-006.7: the tasks and projects in Later not looked at since the reset started, at most 10,
 * with a Later project as one item and its tasks left out.
 */
async function laterPool(product: Kysely<ProductTables>, resetStartedAt: Date) {
  const hidden = await laterProjectIds(product);
  const tasks = await product
    .selectFrom("tasks")
    .selectAll()
    .where("state", "=", "later")
    .where((builder) =>
      builder.or([
        builder("last_looked_at", "is", null),
        builder("last_looked_at", "<", resetStartedAt),
      ]),
    )
    .execute();
  const projects = await laterProjectsNotLookedAt(product, resetStartedAt);
  return {
    tasks: tasks.filter((row) => !row.project_id || !hidden.has(row.project_id)),
    projects,
  };
}

/** AC-006.13: the unbounded pool a fixed list's items must still belong to, before the limit of 10. */
export async function laterEligibleKeys(
  product: Kysely<ProductTables>,
  resetStartedAt: Date,
): Promise<Set<string>> {
  const pool = await laterPool(product, resetStartedAt);
  return new Set([
    ...pool.tasks.map((task) => `task:${task.id}`),
    ...pool.projects.map((project) => `project:${project.id}`),
  ]);
}

/**
 * AC-006.7: the tasks and projects in Later not looked at since the reset started, at most 10,
 * with a Later project as one item and its tasks left out.
 */
export async function laterSources(
  product: Kysely<ProductTables>,
  resetStartedAt: Date,
): Promise<ResetSource[]> {
  const pool = await laterPool(product, resetStartedAt);
  const entries = [
    ...pool.tasks.map((task) => ({
      candidate: {
        kind: "task" as const,
        id: task.id,
        lastLookedAt: task.last_looked_at?.toISOString() ?? null,
        caughtAt: task.created_at.toISOString(),
      },
      source: { kind: "task" as const, task },
    })),
    ...pool.projects.map((project) => ({
      candidate: {
        kind: "project" as const,
        id: project.id,
        lastLookedAt: project.last_looked_at?.toISOString() ?? null,
        caughtAt: project.created_at.toISOString(),
      },
      source: { kind: "project" as const, project },
    })),
  ];
  const chosen = chooseLater(
    entries.map((entry) => entry.candidate),
    resetStartedAt.toISOString(),
  );
  const sources = new Map(
    entries.map((entry) => [`${entry.candidate.kind}:${entry.candidate.id}`, entry.source]),
  );
  return chosen.map((candidate) => sources.get(`${candidate.kind}:${candidate.id}`) as ResetSource);
}
