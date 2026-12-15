import { Temporal } from "temporal-polyfill";
import { addDays, compareDays } from "./day.ts";

/**
 * R-010: the reset day, the weeks that count, and the line Ready shows. These rules take today,
 * the schedule and the sign-up day as inputs, so a reset counts for the account's week whatever
 * the device says.
 */

/** Sunday, as Temporal counts (Monday is 1). The starting reset day before any change. */
export const resetDay = 7;

export const weekdayNames = [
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

export type ResetDayChange = {
  startsOn: string;
  day: number;
  stretchedFrom: string;
};

/** Oldest change first. An empty schedule means every week starts on Sunday. */
export type ResetSchedule = readonly ResetDayChange[];

export type PendingResetDayChange = {
  day: number;
  startsOn: string;
  thisWeekEndsOn: string;
};

export type ResetDaySetting = {
  day: number;
  change: PendingResetDayChange | null;
};

export function weekdayName(day: number): string {
  return weekdayNames[day - 1] ?? "Sunday";
}

/** The reset day on or before a day: the first day of the reset week it belongs to. */
export function weekStart(day: string, startDay: number): string {
  const date = Temporal.PlainDate.from(day);
  const back = (date.dayOfWeek - startDay + 7) % 7;
  return date.subtract({ days: back }).toString();
}

/** The first day of the reset week after the one a day belongs to, for a fixed weekday. */
export function nextWeekStart(day: string, startDay: number): string {
  return addDays(weekStart(day, startDay), 7);
}

/** The first day strictly after `day` that falls on `targetDay` (1 = Monday .. 7 = Sunday). */
function nextWeekdayAfter(day: string, targetDay: number): string {
  const date = Temporal.PlainDate.from(day);
  let ahead = (targetDay - date.dayOfWeek + 7) % 7;
  if (ahead === 0) ahead = 7;
  return date.add({ days: ahead }).toString();
}

/** The reset weekday in force on `day`: the latest change with startsOn <= day, or Sunday. */
export function dayInForce(day: string, schedule: ResetSchedule): number {
  let active = resetDay;
  for (const entry of schedule) {
    if (compareDays(entry.startsOn, day) <= 0) active = entry.day;
  }
  return active;
}

/** The first day of the reset week `day` belongs to, accounting for reset day changes. */
export function weekStartsOn(day: string, schedule: ResetSchedule): string {
  for (const entry of schedule) {
    if (compareDays(entry.stretchedFrom, day) <= 0 && compareDays(day, entry.startsOn) < 0) {
      return entry.stretchedFrom;
    }
  }
  return weekStart(day, dayInForce(day, schedule));
}

/** The first day after `day` whose reset week starts on itself. At most 13 days ahead. */
export function nextWeekStartsOn(day: string, schedule: ResetSchedule): string {
  for (let ahead = 1; ahead <= 13; ahead += 1) {
    const candidate = addDays(day, ahead);
    if (weekStartsOn(candidate, schedule) === candidate) return candidate;
  }
  return nextWeekStart(day, dayInForce(day, schedule));
}

/** The `count` reset weeks before `thisWeek`, most recent first. */
export function earlierWeeks(thisWeek: string, schedule: ResetSchedule, count: number): string[] {
  const weeks: string[] = [];
  let cursor = thisWeek;
  for (let i = 0; i < count; i += 1) {
    cursor = weekStartsOn(addDays(cursor, -1), schedule);
    weeks.push(cursor);
  }
  return weeks;
}

/**
 * AC-009.10: drop any waiting change (startsOn > today). If `day` is already in force today,
 * that cancels it; otherwise add a change starting on the first `day` after today.
 */
export function planResetDayChange(
  today: string,
  schedule: ResetSchedule,
  day: number,
): ResetDayChange[] {
  const kept = schedule.filter((entry) => compareDays(entry.startsOn, today) <= 0);
  if (dayInForce(today, kept) === day) return kept;
  return [
    ...kept,
    {
      day,
      startsOn: nextWeekdayAfter(today, day),
      stretchedFrom: weekStartsOn(today, kept),
    },
  ];
}

/** The current reset day and any waiting change, for Settings. */
export function resetDaySetting(today: string, schedule: ResetSchedule): ResetDaySetting {
  const day = dayInForce(today, schedule);
  const pending = schedule.find((entry) => compareDays(entry.startsOn, today) > 0) ?? null;
  return {
    day,
    change: pending
      ? {
          day: pending.day,
          startsOn: pending.startsOn,
          thisWeekEndsOn: addDays(pending.startsOn, -1),
        }
      : null,
  };
}

/** AC-006.9 / AC-009.11: the first reset day after the day someone signed up, never that same day. */
export function firstLineDay(
  signedUpOn: string,
  scheduleOrDay: ResetSchedule | number = resetDay,
): string {
  if (typeof scheduleOrDay === "number") return nextWeekdayAfter(signedUpOn, scheduleOrDay);
  return nextWeekStartsOn(signedUpOn, scheduleOrDay);
}

export type ResetLine = "due" | "carry_on" | null;

/** AC-006.9 / AC-009.11: one line on Ready, until the week counts or the person dismisses it. */
export function resetLine({
  today,
  signedUpOn,
  counted,
  dismissedWeek,
  unfinished,
  resetDay: fixedDay = resetDay,
  schedule,
}: {
  today: string;
  signedUpOn: string;
  /** Whether this reset week already has a counted reset. */
  counted: boolean;
  /** The week the person dismissed the line for, if any. */
  dismissedWeek: string | null;
  /** Whether a reset under way can still be carried on. */
  unfinished: boolean;
  resetDay?: number;
  schedule?: ResetSchedule;
}): ResetLine {
  const first = schedule ? firstLineDay(signedUpOn, schedule) : firstLineDay(signedUpOn, fixedDay);
  if (compareDays(today, first) < 0) return null;
  if (counted) return null;
  const thisWeek = schedule ? weekStartsOn(today, schedule) : weekStart(today, fixedDay);
  if (dismissedWeek === thisWeek) return null;
  return unfinished ? "carry_on" : "due";
}

/**
 * AC-006.10 / AC-009.11: how many of the last weeks have a counted reset. The window is this
 * week and the five before it, walked by reset weeks rather than fixed 7-day steps, or every
 * week since the first one when there are fewer.
 */
export function resetsFinished({
  firstWeek,
  thisWeek,
  countedWeeks,
  schedule = [],
}: {
  firstWeek: string | null;
  thisWeek: string;
  countedWeeks: readonly string[];
  schedule?: ResetSchedule;
}): { weeks: number; of: number } | null {
  if (firstWeek === null || compareDays(thisWeek, firstWeek) < 0) return null;
  const recent = [thisWeek, ...earlierWeeks(thisWeek, schedule, 5)].filter(
    (week) => compareDays(week, firstWeek) >= 0,
  );
  const of = recent.length;
  const windowStart = recent[recent.length - 1] ?? thisWeek;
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

/** "21 December", with the year when it isn't today's year. */
export function dayMonth(day: string, today: string): string {
  const date = Temporal.PlainDate.from(day);
  const year = date.year === Number(today.slice(0, 4)) ? "" : ` ${date.year}`;
  return `${date.day} ${months[date.month - 1]}${year}`;
}

/** "Sunday 20 December", with the year when it isn't today's year. */
export function weekdayDay(day: string, today: string): string {
  const date = Temporal.PlainDate.from(day);
  return `${weekdayName(date.dayOfWeek)} ${dayMonth(day, today)}`;
}

/** AC-009.10: the waiting words in Settings when a reset day change hasn't started yet. */
export function resetDayChangeWords(change: PendingResetDayChange, today: string): string {
  return `This week runs until ${weekdayDay(change.thisWeekEndsOn, today)}. Weeks start on ${weekdayName(change.day)}s from ${dayMonth(change.startsOn, today)}.`;
}
