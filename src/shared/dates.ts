import { Temporal } from "temporal-polyfill";
import { compareDays } from "./day.ts";
import { noteLimit } from "./split-thought.ts";
import { countCharacters } from "./text.ts";

/**
 * R-009: the rules for due and bring back dates. They take today as an input and never read the
 * clock, so the same task says the same words everywhere.
 */

const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A day that exists, written `YYYY-MM-DD`, between 2000 and 2099. */
export function isRealDay(text: string): boolean {
  const parts = dayPattern.exec(text);
  if (!parts) return false;
  const year = Number(parts[1]);
  if (year < 2000 || year > 2099) return false;
  try {
    Temporal.PlainDate.from(text);
    return true;
  } catch {
    return false;
  }
}

/** How many days from today a day is: negative for a day that has gone. */
function daysAway(day: string, today: string): number {
  return Temporal.PlainDate.from(day).since(Temporal.PlainDate.from(today)).days;
}

function weekdayName(day: string): string {
  return weekdays[Temporal.PlainDate.from(day).dayOfWeek - 1] as string;
}

/** "4 Dec", or "12 Jan 2027" when the year isn't today's. */
export function shortDay(day: string, today: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const words = `${date} ${months[month - 1]}`;
  return year === Number(today.slice(0, 4)) ? words : `${words} ${year}`;
}

/** A returned task's note always shows the year, because it may be read much later. */
function longDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return `${date} ${months[month - 1]} ${year}`;
}

export type DueKind = "overdue" | "today" | "later";
export type DueWords = { text: string; kind: DueKind };

/** AC-005.1: a dated task always says so in words, so colour is never the only sign. */
export function dueWords(dueOn: string, today: string): DueWords {
  const away = daysAway(dueOn, today);
  if (away < 0) return { text: `overdue since ${shortDay(dueOn, today)}`, kind: "overdue" };
  if (away === 0) return { text: "due today", kind: "today" };
  if (away === 1) return { text: "due tomorrow", kind: "later" };
  if (away <= 6) return { text: `due ${weekdayName(dueOn)}`, kind: "later" };
  return { text: `due ${shortDay(dueOn, today)}`, kind: "later" };
}

/**
 * AC-005.5: the words for a bring back day. A day that has come has done its job, except in a
 * project in Later, where it waits for the project to be active.
 */
export function bringBackWords(on: string, today: string): string {
  const away = daysAway(on, today);
  if (away <= 0) return "back when its project is active";
  if (away === 1) return "back tomorrow";
  if (away <= 6) return `back ${weekdayName(on)}`;
  return `back ${shortDay(on, today)}`;
}

/** AC-005.1: what a closed place on a phone says beside its count, or null when nothing is due. */
export function dueMark(tasks: readonly { dueOn: string | null }[], today: string): string | null {
  let overdue = 0;
  let dueToday = 0;
  for (const task of tasks) {
    if (!task.dueOn) continue;
    const away = daysAway(task.dueOn, today);
    if (away < 0) overdue += 1;
    else if (away === 0) dueToday += 1;
  }
  const parts: string[] = [];
  if (overdue > 0) parts.push(`${overdue} overdue`);
  if (dueToday > 0) parts.push(`${dueToday} due today`);
  return parts.length === 0 ? null : parts.join(", ");
}

/** AC-005.3 and AC-005.5: Ready or Later, waiting for a day that is still ahead. */
export function isComingBack(
  task: { state: string; bringBackOn: string | null },
  today: string,
): boolean {
  if (task.state !== "ready" && task.state !== "later") return false;
  return task.bringBackOn !== null && compareDays(task.bringBackOn, today) > 0;
}

export type DateFields = {
  dueOn?: "not_a_day";
  bringBackOn?: "not_a_day" | "not_future" | "after_due";
};

/**
 * AC-005.7: the refusals shared by the card and the task page. `dueOn` is the due date that will
 * be saved, so a bring back date is checked against it. An overdue due date never clashes.
 */
export function checkDates({
  dueOn,
  bringBackOn,
  today,
}: {
  dueOn?: string | null;
  bringBackOn?: string | null;
  today: string;
}): DateFields {
  const fields: DateFields = {};
  const dueIsReal = dueOn === null || dueOn === undefined ? null : isRealDay(dueOn);
  if (dueIsReal === false) fields.dueOn = "not_a_day";
  if (bringBackOn !== null && bringBackOn !== undefined) {
    if (!isRealDay(bringBackOn)) fields.bringBackOn = "not_a_day";
    else if (compareDays(bringBackOn, today) <= 0) fields.bringBackOn = "not_future";
    else if (
      dueIsReal === true &&
      dueOn !== null &&
      dueOn !== undefined &&
      compareDays(dueOn, today) >= 0 &&
      compareDays(bringBackOn, dueOn) > 0
    ) {
      fields.bringBackOn = "after_due";
    }
  }
  return fields;
}

/**
 * AC-005.4: the first line of a note says what a task lost when it went back to Unsorted. With
 * nothing to say, or no room for the line, the note is left as it was.
 */
export function returnedNote({
  note,
  dueOn,
  projectName,
}: {
  note: string;
  dueOn: string | null;
  projectName: string | null;
}): string {
  if (!dueOn && !projectName) return note;
  let line = dueOn ? `Was due ${longDay(dueOn)}` : "";
  if (dueOn && projectName) line += `, in project ${projectName}`;
  else if (projectName) line = `In project ${projectName}`;
  const next = note === "" ? line : `${line}\n\n${note}`;
  return countCharacters(next) > noteLimit ? note : next;
}
