import { Temporal } from "temporal-polyfill";
import { addDays, compareDays } from "./day.ts";

/**
 * R-010: the reset day, the weeks that count, and the line Ready shows. These rules take today,
 * the reset day and the sign-up day as inputs, so a reset counts for the account's week whatever
 * the device says. Feature 009 makes the reset day a setting, which is why it is always an input.
 */

/** Sunday, as Temporal counts (Monday is 1). */
export const resetDay = 7;

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** The reset day on or before a day: the first day of the reset week it belongs to. */
export function weekStart(day: string, resetDay: number): string {
  const date = Temporal.PlainDate.from(day);
  const back = (date.dayOfWeek - resetDay + 7) % 7;
  return date.subtract({ days: back }).toString();
}

/** The first day of the reset week after the one a day belongs to. */
export function nextWeekStart(day: string, resetDay: number): string {
  return addDays(weekStart(day, resetDay), 7);
}

/** AC-006.9: the first reset day after the day someone signed up, never that same day. */
export function firstLineDay(signedUpOn: string, resetDay: number): string {
  const start = Temporal.PlainDate.from(signedUpOn);
  let ahead = (resetDay - start.dayOfWeek + 7) % 7;
  if (ahead === 0) ahead = 7;
  return start.add({ days: ahead }).toString();
}

export type ResetLine = "due" | "carry_on" | null;

/** AC-006.9: one line on Ready, until the week counts or the person dismisses it. */
export function resetLine({
  today,
  signedUpOn,
  counted,
  dismissedWeek,
  unfinished,
  resetDay,
}: {
  today: string;
  signedUpOn: string;
  /** Whether this reset week already has a counted reset. */
  counted: boolean;
  /** The week the person dismissed the line for, if any. */
  dismissedWeek: string | null;
  /** Whether a reset under way can still be carried on. */
  unfinished: boolean;
  resetDay: number;
}): ResetLine {
  if (compareDays(today, firstLineDay(signedUpOn, resetDay)) < 0) return null;
  if (counted) return null;
  if (dismissedWeek === weekStart(today, resetDay)) return null;
  return unfinished ? "carry_on" : "due";
}

/**
 * AC-006.10: how many of the last weeks have a counted reset. The window is this week and the
 * five before it, or every week since the first one when there are fewer. A week before the first
 * one never counts, and two resets in one week count once.
 */
export function resetsFinished({
  firstWeek,
  thisWeek,
  countedWeeks,
}: {
  firstWeek: string | null;
  thisWeek: string;
  countedWeeks: readonly string[];
}): { weeks: number; of: number } | null {
  if (firstWeek === null || compareDays(thisWeek, firstWeek) < 0) return null;
  const since = Temporal.PlainDate.from(thisWeek).since(Temporal.PlainDate.from(firstWeek)).days;
  const of = Math.min(6, Math.floor(since / 7) + 1);
  const windowStart = addDays(thisWeek, 7 * (1 - of));
  const counted = new Set(
    countedWeeks.filter(
      (week) => compareDays(week, windowStart) >= 0 && compareDays(week, thisWeek) <= 0,
    ),
  );
  return { weeks: counted.size, of };
}

/** AC-006.10: the words Settings shows, or nothing before the first week. */
export function finishedWords(
  finished: {
    weeks: number;
    of: number;
  } | null,
): string | null {
  if (finished === null) return null;
  const { weeks, of } = finished;
  if (of === 6) return `Resets finished: ${weeks} of the last 6 weeks`;
  return `Resets finished: ${weeks} of ${of} ${of === 1 ? "week" : "weeks"}`;
}

/** "Sunday 20 December", with the year when it isn't today's year. */
export function weekdayDay(day: string, today: string): string {
  const date = Temporal.PlainDate.from(day);
  const year = date.year === Number(today.slice(0, 4)) ? "" : ` ${date.year}`;
  return `${weekdays[date.dayOfWeek - 1]} ${date.day} ${months[date.month - 1]}${year}`;
}
