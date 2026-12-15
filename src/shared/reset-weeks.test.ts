import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { addDays, compareDays } from "./day.ts";
import {
  dayInForce,
  earlierWeeks,
  finishedWords,
  firstLineDay,
  nextWeekStart,
  nextWeekStartsOn,
  planResetDayChange,
  type ResetSchedule,
  resetDay,
  resetDayChangeWords,
  resetDaySetting,
  resetLine,
  resetsFinished,
  weekdayDay,
  weekStart,
  weekStartsOn,
} from "./reset-weeks.ts";

const sunday = "2026-12-13";

function line(over: Partial<Parameters<typeof resetLine>[0]> = {}) {
  return resetLine({
    today: "2026-12-20",
    signedUpOn: "2026-12-01",
    counted: false,
    dismissedWeek: null,
    unfinished: false,
    resetDay,
    ...over,
  });
}

describe("weekStart and nextWeekStart", () => {
  test("every weekday belongs to the Sunday on or before it", () => {
    for (const [day, start] of [
      ["2026-12-13", "2026-12-13"],
      ["2026-12-14", "2026-12-13"],
      ["2026-12-15", "2026-12-13"],
      ["2026-12-16", "2026-12-13"],
      ["2026-12-17", "2026-12-13"],
      ["2026-12-18", "2026-12-13"],
      ["2026-12-19", "2026-12-13"],
    ] as const) {
      expect(weekStart(day, resetDay), day).toBe(start);
      expect(nextWeekStart(day, resetDay), day).toBe("2026-12-20");
    }
  });

  test("the week crosses the end of the year", () => {
    expect(weekStart("2026-12-31", resetDay)).toBe("2026-12-27");
    expect(nextWeekStart("2027-01-01", resetDay)).toBe("2027-01-03");
    expect(weekStart("2027-01-03", resetDay)).toBe("2027-01-03");
  });

  test("another reset day moves every week", () => {
    // Wednesday, which Temporal counts as 3.
    expect(weekStart("2026-12-17", 3)).toBe("2026-12-16");
    expect(weekStart("2026-12-16", 3)).toBe("2026-12-16");
    expect(nextWeekStart("2026-12-17", 3)).toBe("2026-12-23");
  });
});

describe("firstLineDay", () => {
  test("is the first reset day after signing up, never the same day", () => {
    expect(firstLineDay("2026-12-13", resetDay)).toBe("2026-12-20");
    expect(firstLineDay("2026-12-14", resetDay)).toBe("2026-12-20");
    expect(firstLineDay("2026-12-19", resetDay)).toBe("2026-12-20");
    expect(firstLineDay("2026-12-20", resetDay)).toBe("2026-12-27");
  });

  test("follows another reset day", () => {
    expect(firstLineDay("2026-12-13", 3)).toBe("2026-12-16");
    expect(firstLineDay("2026-12-16", 3)).toBe("2026-12-23");
  });
});

describe("resetLine", () => {
  test("shows nothing before the first reset day after sign-up", () => {
    expect(line({ today: "2026-12-19", signedUpOn: "2026-12-14" })).toBeNull();
  });

  test("is due from the first reset day, and says carry on when a reset is unfinished", () => {
    expect(line({ today: "2026-12-20", signedUpOn: "2026-12-14" })).toBe("due");
    expect(line({ unfinished: true })).toBe("carry_on");
  });

  test("goes once the week has counted", () => {
    expect(line({ counted: true })).toBeNull();
  });

  test("goes when dismissed, until the next reset day", () => {
    const dismissedWeek = "2026-12-20";
    expect(line({ today: "2026-12-20", dismissedWeek })).toBeNull();
    expect(line({ today: "2026-12-26", dismissedWeek })).toBeNull();
    expect(line({ today: "2026-12-27", dismissedWeek })).toBe("due");
  });

  test("a dismissal in one week doesn't hide the next", () => {
    expect(line({ today: "2026-12-27", dismissedWeek: "2026-12-13" })).toBe("due");
  });

  test("another reset day moves the first line and the dismissal", () => {
    expect(line({ today: "2026-12-16", signedUpOn: "2026-12-13", resetDay: 3 })).toBe("due");
    expect(
      line({
        today: "2026-12-17",
        signedUpOn: "2026-12-13",
        resetDay: 3,
        dismissedWeek: "2026-12-16",
      }),
    ).toBeNull();
  });
});

describe("resetsFinished", () => {
  test("says nothing before the first week", () => {
    expect(resetsFinished({ firstWeek: null, thisWeek: sunday, countedWeeks: [] })).toBeNull();
  });

  test("counts one to six weeks from the first one", () => {
    expect(resetsFinished({ firstWeek: sunday, thisWeek: sunday, countedWeeks: [] })).toEqual({
      weeks: 0,
      of: 1,
    });
    expect(
      resetsFinished({ firstWeek: "2026-11-29", thisWeek: sunday, countedWeeks: [sunday] }),
    ).toEqual({ weeks: 1, of: 3 });
    expect(
      resetsFinished({
        firstWeek: "2026-11-22",
        thisWeek: sunday,
        countedWeeks: ["2026-11-22", "2026-11-29", "2026-12-06"],
      }),
    ).toEqual({ weeks: 3, of: 4 });
  });

  test("the window is the last six weeks, this week included", () => {
    expect(
      resetsFinished({
        firstWeek: "2026-10-25",
        thisWeek: sunday,
        countedWeeks: ["2026-11-01", "2026-12-06", "2026-12-13"],
      }),
    ).toEqual({ weeks: 2, of: 6 });
  });

  test("a week before the first one never counts", () => {
    expect(
      resetsFinished({
        firstWeek: "2026-11-29",
        thisWeek: sunday,
        countedWeeks: ["2026-11-22", "2026-12-13"],
      }),
    ).toEqual({ weeks: 1, of: 3 });
  });

  test("two resets in one week count once", () => {
    expect(
      resetsFinished({
        firstWeek: "2026-11-29",
        thisWeek: sunday,
        countedWeeks: [sunday, sunday, sunday],
      }),
    ).toEqual({ weeks: 1, of: 3 });
  });

  test("a this week before the first week says nothing", () => {
    expect(
      resetsFinished({ firstWeek: sunday, thisWeek: "2026-12-06", countedWeeks: [] }),
    ).toBeNull();
  });
});

describe("finishedWords", () => {
  test("the three shapes", () => {
    expect(finishedWords({ weeks: 4, of: 6 })).toBe("Resets finished: 4 of the last 6 weeks");
    expect(finishedWords({ weeks: 2, of: 3 })).toBe("Resets finished: 2 of 3 weeks");
    expect(finishedWords({ weeks: 0, of: 1 })).toBe("Resets finished: 0 of 1 week");
    expect(finishedWords(null)).toBeNull();
  });
});

describe("weekdayDay", () => {
  test("names the weekday, day and month, with the year when it isn't this one", () => {
    expect(weekdayDay("2026-12-13", "2026-12-14")).toBe("Sunday 13 December");
    expect(weekdayDay("2026-12-20", "2027-01-02")).toBe("Sunday 20 December 2026");
    expect(weekdayDay("2027-01-03", "2026-12-14")).toBe("Sunday 3 January 2027");
  });
});

describe("AC-009.10 and AC-009.11 reset weeks with changes", () => {
  test("Tuesday 15 December 2026 changed from Sunday to Monday stretches the week to 13–20 December", () => {
    const schedule = planResetDayChange("2026-12-15", [], 1);
    expect(schedule).toEqual([{ day: 1, startsOn: "2026-12-21", stretchedFrom: "2026-12-13" }]);

    for (const day of [
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]) {
      expect(weekStartsOn(day, schedule), day).toBe("2026-12-13");
      expect(nextWeekStartsOn(day, schedule), day).toBe("2026-12-21");
    }
    expect(weekStartsOn("2026-12-21", schedule)).toBe("2026-12-21");
    expect(nextWeekStartsOn("2026-12-21", schedule)).toBe("2026-12-28");

    const setting = resetDaySetting("2026-12-15", schedule);
    expect(setting).toEqual({
      day: 7,
      change: { day: 1, startsOn: "2026-12-21", thisWeekEndsOn: "2026-12-20" },
    });
    if (!setting.change) throw new Error("expected a pending change");
    expect(resetDayChangeWords(setting.change, "2026-12-15")).toBe(
      "This week runs until Sunday 20 December. Weeks start on Mondays from 21 December.",
    );
  });

  test("choosing today's weekday means the same day next week, never today", () => {
    // Tuesday 15 December 2026 -> Tuesday (2) starts Tuesday 22 December 2026.
    const schedule = planResetDayChange("2026-12-15", [], 2);
    expect(schedule).toEqual([{ day: 2, startsOn: "2026-12-22", stretchedFrom: "2026-12-13" }]);
    expect(weekStartsOn("2026-12-21", schedule)).toBe("2026-12-13");
    expect(weekStartsOn("2026-12-22", schedule)).toBe("2026-12-22");
  });

  test("choosing again before the change starts replaces it, and choosing the old day cancels it", () => {
    const first = planResetDayChange("2026-12-15", [], 1);
    const replaced = planResetDayChange("2026-12-16", first, 4);
    expect(replaced).toEqual([{ day: 4, startsOn: "2026-12-17", stretchedFrom: "2026-12-13" }]);
    const cancelled = planResetDayChange("2026-12-16", replaced, 7);
    expect(cancelled).toEqual([]);
    expect(resetDaySetting("2026-12-16", cancelled)).toEqual({ day: 7, change: null });
  });

  test("every weekday changed to every other weekday on every weekday produces a 1 to 13 day transition", () => {
    // Anchor week starting Monday 2026-12-07..Sunday 2026-12-13 so we can start on any weekday.
    for (let fromDay = 1; fromDay <= 7; fromDay += 1) {
      const base: ResetSchedule =
        fromDay === 7 ? [] : planResetDayChange("2026-12-01", [], fromDay);
      // Pick a week well after base started: 2026-12-14 (Mon) .. 2026-12-20 (Sun).
      for (let offset = 0; offset < 7; offset += 1) {
        const today = addDays("2026-12-14", offset);
        expect(dayInForce(today, base)).toBe(fromDay);
        for (let toDay = 1; toDay <= 7; toDay += 1) {
          if (toDay === fromDay) {
            expect(planResetDayChange(today, base, toDay)).toEqual(base);
            continue;
          }
          const next = planResetDayChange(today, base, toDay);
          const added = next[next.length - 1];
          if (!added) throw new Error("expected a planned change");
          expect(added.day).toBe(toDay);
          expect(compareDays(added.startsOn, today)).toBeGreaterThan(0);
          expect(added.stretchedFrom).toBe(weekStartsOn(today, base));
          // Every day in [stretchedFrom, startsOn) belongs to stretchedFrom.
          let days = 0;
          let cursor = added.stretchedFrom;
          while (compareDays(cursor, added.startsOn) < 0) {
            expect(weekStartsOn(cursor, next)).toBe(added.stretchedFrom);
            cursor = addDays(cursor, 1);
            days += 1;
          }
          expect(days).toBeGreaterThanOrEqual(1);
          expect(days).toBeLessThanOrEqual(13);
          expect(weekStartsOn(added.startsOn, next)).toBe(added.startsOn);
        }
      }
    }
  });

  test("a reset day change crosses the end of the year", () => {
    // Tuesday 29 December 2026, change from Sunday to Thursday (4): starts 31 Dec 2026.
    const toThursday = planResetDayChange("2026-12-29", [], 4);
    expect(toThursday).toEqual([{ day: 4, startsOn: "2026-12-31", stretchedFrom: "2026-12-27" }]);
    expect(weekStartsOn("2026-12-30", toThursday)).toBe("2026-12-27");
    expect(weekStartsOn("2026-12-31", toThursday)).toBe("2026-12-31");
    expect(weekStartsOn("2027-01-01", toThursday)).toBe("2026-12-31");
    expect(nextWeekStartsOn("2027-01-01", toThursday)).toBe("2027-01-07");

    // Tuesday 29 December 2026, change from Sunday to Monday (1): starts 4 January 2027.
    const toMonday = planResetDayChange("2026-12-29", [], 1);
    const setting = resetDaySetting("2026-12-29", toMonday);
    if (!setting.change) throw new Error("expected a pending change");
    expect(resetDayChangeWords(setting.change, "2026-12-29")).toBe(
      "This week runs until Sunday 3 January 2027. Weeks start on Mondays from 4 January 2027.",
    );
  });

  test("earlierWeeks walks across stretched and shortened weeks", () => {
    // Stretched 8-day week 2026-12-13..2026-12-20, then shortened 3-day week 2026-12-21..2026-12-23.
    let schedule = planResetDayChange("2026-12-15", [], 1);
    schedule = planResetDayChange("2026-12-21", schedule, 4);
    expect(earlierWeeks("2026-12-24", schedule, 5)).toEqual([
      "2026-12-21",
      "2026-12-13",
      "2026-12-06",
      "2026-11-29",
      "2026-11-22",
    ]);
    expect(
      resetsFinished({
        firstWeek: "2026-12-06",
        thisWeek: "2026-12-24",
        countedWeeks: ["2026-12-13", "2026-12-21", "2026-12-24"],
        schedule,
      }),
    ).toEqual({ weeks: 3, of: 4 });
  });

  test("firstLineDay and resetLine follow a schedule change", () => {
    const schedule = planResetDayChange("2026-12-15", [], 1);
    expect(firstLineDay("2026-12-14", schedule)).toBe("2026-12-21");
    expect(
      resetLine({
        today: "2026-12-20",
        signedUpOn: "2026-12-14",
        counted: false,
        dismissedWeek: null,
        unfinished: false,
        schedule,
      }),
    ).toBeNull();
    expect(
      resetLine({
        today: "2026-12-21",
        signedUpOn: "2026-12-14",
        counted: false,
        dismissedWeek: null,
        unfinished: false,
        schedule,
      }),
    ).toBe("due");
    // Dismissed in the stretched week stays dismissed on the old Sunday 20 December.
    expect(
      resetLine({
        today: "2026-12-20",
        signedUpOn: "2026-12-01",
        counted: false,
        dismissedWeek: "2026-12-13",
        unfinished: false,
        schedule,
      }),
    ).toBeNull();
    expect(
      resetLine({
        today: "2026-12-21",
        signedUpOn: "2026-12-01",
        counted: false,
        dismissedWeek: "2026-12-13",
        unfinished: false,
        schedule,
      }),
    ).toBe("due");
  });

  test("property: any sequence of planned changes partitions the calendar into 1–13 day weeks", () => {
    const stepArb = fc.record({
      advanceDays: fc.integer({ min: 0, max: 20 }),
      day: fc.integer({ min: 1, max: 7 }),
    });
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 0, maxLength: 12 }), (steps) => {
        let today = "2026-12-01";
        let schedule: ResetSchedule = [];
        for (const step of steps) {
          today = addDays(today, step.advanceDays);
          schedule = planResetDayChange(today, schedule, step.day);
        }

        // Check every day from 2026-11-15 through 30 days past the final date.
        const start = "2026-11-15";
        const end = addDays(today, 30);
        let cursor = start;
        let currentWeek = weekStartsOn(cursor, schedule);
        let weekDays = 0;

        while (compareDays(cursor, end) <= 0) {
          const w = weekStartsOn(cursor, schedule);
          // Every day's week starts on or before that day, and that start day belongs to itself.
          expect(compareDays(w, cursor)).toBeLessThanOrEqual(0);
          expect(weekStartsOn(w, schedule)).toBe(w);

          if (w === currentWeek) {
            weekDays += 1;
          } else {
            // Weeks never overlap or leave gaps: the new week starts on this exact day.
            expect(w).toBe(cursor);
            expect(weekDays).toBeGreaterThanOrEqual(1);
            expect(weekDays).toBeLessThanOrEqual(13);
            expect(nextWeekStartsOn(currentWeek, schedule)).toBe(w);
            expect(earlierWeeks(w, schedule, 1)).toEqual([currentWeek]);
            currentWeek = w;
            weekDays = 1;
          }
          cursor = addDays(cursor, 1);
        }
        expect(weekDays).toBeGreaterThanOrEqual(1);
        expect(weekDays).toBeLessThanOrEqual(13);
      }),
      { numRuns: 200 },
    );
  });
});
