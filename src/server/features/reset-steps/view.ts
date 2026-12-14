import type { Kysely } from "kysely";
import type { StepAt, StepResult, TwoWeeks } from "../../../shared/reset-steps.ts";
import { currentStep } from "../../../shared/reset-steps.ts";
import { nextWeekStart, resetDay, weekStart } from "../../../shared/reset-weeks.ts";
import type { Database } from "../../db/open-database.ts";
import type { ProductTables, ProjectRow, TaskRow } from "../../db/tables.ts";
import { type FullProjectSummary, projectSummaries } from "../project-changes/index.ts";
import { projectRowsById } from "../projects/index.ts";
import {
  countedWeek,
  countedWeekByOther,
  itemsOf,
  latestEnded,
  type Reset,
  unfinishedReset,
} from "../resets/index.ts";
import {
  chaseRows,
  type ListItem,
  laterSources,
  looseEndRows,
  taskRowsById,
  twoWeekRows,
} from "../tasks/index.ts";

/** R-010: one thing steps 4 and 5 ask about, shaped as a list row plus its project's state. */
export type ResetViewItem = ListItem & { projectStuck: boolean };

export type StuckProject = { id: string; name: string; doneWhen: string };

export type WeekInfo = { startsOn: string; nextStartsOn: string; counted: boolean };

export type Ending = { id: string; weekStartsOn: string | null; alreadyCounted: boolean };

export type ResetView = {
  week: WeekInfo;
  reset: null | {
    id: string;
    results: StepResult[];
    /** The first step still to do, or "skipped" while only skipped steps remain. */
    at: Exclude<StepAt, null>;
    left: number;
    weeks: TwoWeeks | null;
    projects: StuckProject[] | null;
    items: ResetViewItem[] | null;
  };
  ended: Ending | null;
  now: { looseEnds: number; stuck: number };
};

/** AC-006.3: how many loose ends are left, without building the sorting list. */
export async function looseEndsCount(product: Kysely<ProductTables>): Promise<number> {
  return (await looseEndRows(product)).length;
}

/** AC-006.5: the active projects still stuck, in the Projects order. */
export async function stuckProjects(
  product: Kysely<ProductTables>,
  today: string,
): Promise<{ summaries: FullProjectSummary[]; stuck: StuckProject[] }> {
  const summaries = await projectSummaries(product, today);
  return {
    summaries,
    stuck: summaries
      .filter((summary) => summary.stuck)
      .map(({ id, name, doneWhen }) => ({ id, name, doneWhen })),
  };
}

function taskItem(row: TaskRow, projectName: string | null, projectStuck: boolean): ResetViewItem {
  return {
    kind: "task",
    id: row.id,
    lastChangeId: row.last_change_id,
    words: row.words,
    placeId: row.place_id,
    withWhom: row.with_whom,
    handedOverOn: row.handed_over_on,
    doneAt: row.done_at?.toISOString() ?? null,
    trashedAt: null,
    daysLeft: null,
    projectId: row.project_id,
    projectName,
    dueOn: row.due_on,
    bringBackOn: row.bring_back_on,
    trashedWithProject: false,
    projectStuck,
  };
}

function projectItem(row: ProjectRow): ResetViewItem {
  return {
    kind: "project",
    id: row.id,
    lastChangeId: row.last_change_id,
    words: row.name,
    placeId: null,
    withWhom: null,
    handedOverOn: null,
    doneAt: null,
    trashedAt: null,
    daysLeft: null,
    projectId: null,
    projectName: null,
    dueOn: null,
    bringBackOn: null,
    trashedWithProject: false,
    projectStuck: false,
  };
}

function sourceKey(
  source: { kind: "task"; task: TaskRow } | { kind: "project"; project: ProjectRow },
) {
  return source.kind === "task" ? `task:${source.task.id}` : `project:${source.project.id}`;
}

/**
 * AC-006.6 and AC-006.7: the items still left, in the order the step fixed when it opened. One no
 * longer in the list it came from counts as answered, so a change on another screen settles it.
 */
export async function itemsLeft(
  product: Kysely<ProductTables>,
  reset: Reset,
  step: 4 | 5,
  today: string,
): Promise<ResetViewItem[]> {
  const stored = await itemsOf(product, reset.id, step);
  const unanswered = stored.filter((item) => item.answeredAt === null);
  if (unanswered.length === 0) return [];

  const eligible = new Set(
    step === 4
      ? (await chaseRows(product, today)).map((row) => `task:${row.id}`)
      : (await laterSources(product, reset.startedAt)).map(sourceKey),
  );
  const left = unanswered.filter((item) =>
    eligible.has(item.taskId ? `task:${item.taskId}` : `project:${item.projectId ?? ""}`),
  );

  const { summaries } = await stuckProjects(product, today);
  const stuckOf = new Map(summaries.map((summary) => [summary.id, summary.stuck]));
  const tasks = await taskRowsById(
    product,
    left.flatMap((item) => (item.taskId ? [item.taskId] : [])),
  );
  const projects = await projectRowsById(
    product,
    left.flatMap((item) => (item.projectId ? [item.projectId] : [])),
  );
  const allProjects = await projectRowsById(
    product,
    [...tasks.values()].flatMap((row) => (row.project_id ? [row.project_id] : [])),
  );

  return left.flatMap((item): ResetViewItem[] => {
    if (item.taskId) {
      const row = tasks.get(item.taskId);
      if (!row) return [];
      const project = row.project_id ? allProjects.get(row.project_id) : undefined;
      return [
        taskItem(
          row,
          project?.name ?? null,
          row.project_id ? (stuckOf.get(row.project_id) ?? false) : false,
        ),
      ];
    }
    const row = item.projectId ? projects.get(item.projectId) : undefined;
    return row ? [projectItem(row)] : [];
  });
}

async function resetPart(
  product: Kysely<ProductTables>,
  reset: Reset,
  today: string,
  timeZone: string,
): Promise<NonNullable<ResetView["reset"]>> {
  const at = (currentStep(reset.results) ?? "skipped") as Exclude<StepAt, null>;
  if (at === 2) {
    return {
      id: reset.id,
      results: reset.results,
      at,
      left: 0,
      weeks: await twoWeekRows(product, today, timeZone),
      projects: null,
      items: null,
    };
  }
  if (at === 3) {
    const { stuck } = await stuckProjects(product, today);
    return {
      id: reset.id,
      results: reset.results,
      at,
      left: stuck.length,
      weeks: null,
      projects: stuck,
      items: null,
    };
  }
  if (at === 4 || at === 5) {
    const items = await itemsLeft(product, reset, at, today);
    return {
      id: reset.id,
      results: reset.results,
      at,
      left: items.length,
      weeks: null,
      projects: null,
      items,
    };
  }
  const left =
    at === 1 ? await looseEndsCount(product) : (await stuckProjects(product, today)).stuck.length;
  return {
    id: reset.id,
    results: reset.results,
    at,
    left,
    weeks: null,
    projects: null,
    items: null,
  };
}

/** R-010: everything one answer of the reset needs, built in the same transaction as the change. */
export async function viewIn(
  product: Kysely<ProductTables>,
  today: string,
  timeZone: string,
  now: Date,
): Promise<ResetView> {
  const weekStartsOn = weekStart(today, resetDay);
  const reset = await unfinishedReset(product, now);
  const ended = await latestEnded(product);
  const { stuck } = await stuckProjects(product, today);

  return {
    week: {
      startsOn: weekStartsOn,
      nextStartsOn: nextWeekStart(today, resetDay),
      counted: await countedWeek(product, weekStartsOn),
    },
    reset: reset ? await resetPart(product, reset, today, timeZone) : null,
    ended:
      ended === null
        ? null
        : {
            id: ended.id,
            weekStartsOn: ended.weekStartsOn,
            alreadyCounted:
              ended.weekStartsOn !== null
                ? await countedWeekByOther(product, ended.weekStartsOn, ended.id)
                : false,
          },
    now: { looseEnds: await looseEndsCount(product), stuck: stuck.length },
  };
}

/** The view for a route that isn't already inside a transaction. */
export async function resetView(
  withAccount: Database["withAccount"],
  accountId: string,
  today: string,
  timeZone: string,
  now: Date,
): Promise<ResetView> {
  return withAccount(accountId, (product) => viewIn(product, today, timeZone, now));
}
