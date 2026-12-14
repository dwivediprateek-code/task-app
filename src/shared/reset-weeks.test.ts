import { describe, expect, test } from "vitest";
import {
  finishedWords,
  firstLineDay,
  nextWeekStart,
  resetDay,
  resetLine,
  resetsFinished,
  weekdayDay,
  weekStart,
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
