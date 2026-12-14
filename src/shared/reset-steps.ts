import { addDays, compareDays } from "./day.ts";
import { isStuck, type ProjectLine } from "./projects.ts";

/**
 * R-010: the five steps of a reset, and the order of what step 2 shows. Pure functions that take
 * today and the saved results as inputs, so the server and the screen agree on what is left.
 */

export type StepResult = "to_do" | "clear" | "nothing" | "skipped";

export const stepTitles = [
  "Sort every loose end",
  "Look at last week and next week",
  "Give every project a next step",
  "Chase what's with others",
  "Look through Later",
] as const;

export type StepNumber = 1 | 2 | 3 | 4 | 5;

/** The screen's place: a step, "skipped" while only skipped steps remain, or null when all clear. */
export type StepAt = StepNumber | "skipped" | null;

/** The current step is the first one still to do. "Nothing" counts as clear. */
export function currentStep(results: readonly StepResult[]): StepAt {
  const first = results.indexOf("to_do");
  if (first !== -1) return (first + 1) as StepNumber;
  return results.includes("skipped") ? "skipped" : null;
}

/** AC-006.8: doing the skipped steps again puts them back in order, for `settle` to walk. */
export function redoResults(results: readonly StepResult[]): StepResult[] {
  return results.map((result) => (result === "skipped" ? "to_do" : result));
}

export type WeekTaskState = "ready" | "with_others" | "later" | "done";

/** AC-006.4: one row of step 2. `day` is where it is shown. */
export type WeekTask = {
  id: string;
  words: string;
  state: WeekTaskState;
  withWhom: string | null;
  projectName: string | null;
  dueOn: string | null;
  bringBackOn: string | null;
  /** The day it was done, for the Done group. */
  doneOn: string | null;
  day: string;
};

export type TwoWeeks = { overdue: WeekTask[]; ahead: WeekTask[]; done: WeekTask[] };

/** A task can be due and coming back; the earlier day is where it shows, with both dates. */
function aheadDay(task: Pick<WeekTask, "dueOn" | "bringBackOn">): string | null {
  const first = task.dueOn;
  const second = task.bringBackOn;
  if (first === null) return second;
  if (second === null) return first;
  return compareDays(first, second) <= 0 ? first : second;
}

function byDayThenId(a: WeekTask, b: WeekTask): number {
  const byDay = compareDays(a.day, b.day);
  if (byDay !== 0) return byDay;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * AC-006.4: last week's done tasks, everything overdue, and what is due or coming back in the next
 * 7 days. Each task shows once: overdue wins, and the earlier date places a task that has two.
 */
export function groupTwoWeeks(tasks: readonly Omit<WeekTask, "day">[], today: string): TwoWeeks {
  const firstDone = addDays(today, -7);
  const lastAhead = addDays(today, 7);
  const overdue: WeekTask[] = [];
  const ahead: WeekTask[] = [];
  const done: WeekTask[] = [];

  for (const given of tasks) {
    // A day it already came back on is spent, so no row shows it (D-076).
    const spent =
      given.state === "done" ||
      (given.bringBackOn !== null && compareDays(given.bringBackOn, today) < 0);
    const task = spent ? { ...given, bringBackOn: null } : given;
    if (task.state === "done") {
      if (
        task.doneOn !== null &&
        compareDays(task.doneOn, firstDone) >= 0 &&
        compareDays(task.doneOn, today) <= 0
      ) {
        done.push({ ...task, day: task.doneOn });
      }
      continue;
    }
    if (task.dueOn !== null && compareDays(task.dueOn, today) < 0) {
      overdue.push({ ...task, day: task.dueOn });
      continue;
    }
    const day = aheadDay(task);
    if (day !== null && compareDays(day, lastAhead) <= 0) {
      ahead.push({ ...task, day });
    }
  }

  overdue.sort(byDayThenId);
  ahead.sort(byDayThenId);
  done.sort((a, b) => -byDayThenId(a, b));
  return { overdue, ahead, done };
}

/**
 * AC-006.11: ask "What's next?" only for a project that is stuck now and wasn't: it just became
 * active, or an answer took its last next step. One already stuck is not asked about again.
 */
export function becameStuck({
  before,
  after,
}: {
  before: ProjectLine;
  after: ProjectLine;
}): boolean {
  return isStuck(after) && !isStuck(before);
}

/** AC-006.7: one thing step 5 may ask about. */
export type LaterCandidate = {
  kind: "task" | "project";
  id: string;
  lastLookedAt: string | null;
  /** The moment it was caught or started, which breaks a tie between two looks. */
  caughtAt: string;
};

/**
 * AC-006.7: the 10 things step 5 asks about, never looked at first, then longest ago, then the
 * oldest caught. Anything looked at since the reset started is left out, so something put into
 * Later during this reset isn't asked about again in it.
 */
export function chooseLater(
  candidates: readonly LaterCandidate[],
  since: string,
  limit = 10,
): LaterCandidate[] {
  return candidates
    .filter((candidate) => candidate.lastLookedAt === null || candidate.lastLookedAt < since)
    .sort((a, b) => {
      if (a.lastLookedAt === null && b.lastLookedAt !== null) return -1;
      if (a.lastLookedAt !== null && b.lastLookedAt === null) return 1;
      if (a.lastLookedAt !== null && b.lastLookedAt !== null && a.lastLookedAt !== b.lastLookedAt) {
        return a.lastLookedAt < b.lastLookedAt ? -1 : 1;
      }
      if (a.caughtAt !== b.caughtAt) return a.caughtAt < b.caughtAt ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .slice(0, limit);
}
