import { describe, expect, test } from "vitest";
import {
  bringBackWords,
  checkDates,
  dueMark,
  dueWords,
  isComingBack,
  isRealDay,
  returnedNote,
  shortDay,
} from "./dates.ts";
import { compareReady } from "./ready.ts";
import { noteLimit } from "./split-thought.ts";

const today = "2026-12-14";

describe("isRealDay", () => {
  test("a real day is YYYY-MM-DD between 2000 and 2099", () => {
    expect(isRealDay("2026-12-14")).toBe(true);
    expect(isRealDay("2000-01-01")).toBe(true);
    expect(isRealDay("2099-12-31")).toBe(true);
    expect(isRealDay("2028-02-29")).toBe(true);
  });

  test("a day that doesn't exist, or is written another way, isn't a day", () => {
    for (const text of [
      "2027-02-29",
      "2026-02-30",
      "2026-13-01",
      "2026-00-10",
      "2026-1-1",
      "26-01-01",
      "2026-01-01T00:00:00Z",
      "1999-12-31",
      "2100-01-01",
      "",
      "tomorrow",
    ]) {
      expect(isRealDay(text), text).toBe(false);
    }
  });
});

describe("dueWords", () => {
  test("every row of the requirements' table", () => {
    expect(dueWords("2026-12-04", today)).toEqual({
      text: "overdue since 4 Dec",
      kind: "overdue",
    });
    expect(dueWords("2026-12-14", today)).toEqual({ text: "due today", kind: "today" });
    expect(dueWords("2026-12-15", today)).toEqual({ text: "due tomorrow", kind: "later" });
    expect(dueWords("2026-12-16", today).text).toBe("due Wednesday");
    expect(dueWords("2026-12-20", today).text).toBe("due Sunday");
    expect(dueWords("2026-12-21", today).text).toBe("due 21 Dec");
    expect(dueWords("2027-01-12", today).text).toBe("due 12 Jan 2027");
  });

  test("the year shows only when it isn't this year", () => {
    expect(dueWords("2025-12-20", today).text).toBe("overdue since 20 Dec 2025");
    expect(dueWords("2026-12-24", today).text).toBe("due 24 Dec");
  });

  test("a leap day is tomorrow, at the end of February", () => {
    expect(dueWords("2028-02-29", "2028-02-28").text).toBe("due tomorrow");
    expect(dueWords("2028-03-01", "2028-02-29").text).toBe("due tomorrow");
  });
});

describe("bringBackWords", () => {
  test("every row of the requirements' table", () => {
    expect(bringBackWords("2026-12-04", today)).toBe("back when its project is active");
    expect(bringBackWords("2026-12-14", today)).toBe("back when its project is active");
    expect(bringBackWords("2026-12-15", today)).toBe("back tomorrow");
    expect(bringBackWords("2026-12-16", today)).toBe("back Wednesday");
    expect(bringBackWords("2026-12-20", today)).toBe("back Sunday");
    expect(bringBackWords("2026-12-21", today)).toBe("back 21 Dec");
    expect(bringBackWords("2027-01-12", today)).toBe("back 12 Jan 2027");
  });
});

describe("shortDay", () => {
  test("a day, with its year only when the year differs", () => {
    expect(shortDay("2026-12-04", today)).toBe("4 Dec");
    expect(shortDay("2027-01-12", today)).toBe("12 Jan 2027");
    expect(shortDay("2000-01-01", today)).toBe("1 Jan 2000");
  });
});

describe("dueMark", () => {
  test("nothing due says nothing", () => {
    expect(dueMark([{ dueOn: null }, { dueOn: "2026-12-20" }], today)).toBeNull();
  });

  test("overdue and due today are counted, in that order", () => {
    expect(dueMark([{ dueOn: "2026-12-04" }], today)).toBe("1 overdue");
    expect(dueMark([{ dueOn: "2026-12-04" }, { dueOn: "2026-12-05" }], today)).toBe("2 overdue");
    expect(dueMark([{ dueOn: today }, { dueOn: today }], today)).toBe("2 due today");
    expect(dueMark([{ dueOn: "2026-12-04" }, { dueOn: today }, { dueOn: today }], today)).toBe(
      "1 overdue, 2 due today",
    );
  });
});

describe("isComingBack", () => {
  test("only Ready or Later, waiting for a day after today", () => {
    expect(isComingBack({ state: "ready", bringBackOn: "2026-12-15" }, today)).toBe(true);
    expect(isComingBack({ state: "later", bringBackOn: "2026-12-15" }, today)).toBe(true);
    expect(isComingBack({ state: "ready", bringBackOn: today }, today)).toBe(false);
    expect(isComingBack({ state: "ready", bringBackOn: "2026-12-13" }, today)).toBe(false);
    expect(isComingBack({ state: "ready", bringBackOn: null }, today)).toBe(false);
    expect(isComingBack({ state: "with_others", bringBackOn: "2026-12-15" }, today)).toBe(false);
    expect(isComingBack({ state: "done", bringBackOn: "2026-12-15" }, today)).toBe(false);
  });
});

describe("checkDates", () => {
  test("a day that isn't real is refused", () => {
    expect(checkDates({ dueOn: "2027-02-29", today })).toEqual({ dueOn: "not_a_day" });
    expect(checkDates({ bringBackOn: "2027-02-29", today })).toEqual({
      bringBackOn: "not_a_day",
    });
  });

  test("a bring back day must be after today", () => {
    expect(checkDates({ bringBackOn: today, today })).toEqual({ bringBackOn: "not_future" });
    expect(checkDates({ bringBackOn: "2026-12-13", today })).toEqual({
      bringBackOn: "not_future",
    });
    expect(checkDates({ bringBackOn: "2026-12-15", today })).toEqual({});
  });

  test("a bring back day after a due date that is today or ahead clashes", () => {
    expect(checkDates({ dueOn: today, bringBackOn: "2026-12-15", today })).toEqual({
      bringBackOn: "after_due",
    });
    expect(checkDates({ dueOn: "2026-12-20", bringBackOn: "2026-12-24", today })).toEqual({
      bringBackOn: "after_due",
    });
    expect(checkDates({ dueOn: "2026-12-15", bringBackOn: "2026-12-15", today })).toEqual({});
  });

  test("an overdue due date never clashes with a bring back day", () => {
    expect(checkDates({ dueOn: "2026-12-04", bringBackOn: "2026-12-15", today })).toEqual({});
  });

  test("clearing a date is allowed, and nothing sent says nothing", () => {
    expect(checkDates({ dueOn: null, bringBackOn: null, today })).toEqual({});
    expect(checkDates({ today })).toEqual({});
  });
});

describe("returnedNote", () => {
  test("both parts, the year always showing here", () => {
    expect(
      returnedNote({
        note: "Ask about the gate.",
        dueOn: "2027-01-20",
        projectName: "Garden fence",
      }),
    ).toBe("Was due 20 Jan 2027, in project Garden fence\n\nAsk about the gate.");
  });

  test("only the part that applies", () => {
    expect(returnedNote({ note: "", dueOn: "2027-01-20", projectName: null })).toBe(
      "Was due 20 Jan 2027",
    );
    expect(returnedNote({ note: "", dueOn: null, projectName: "Garden fence" })).toBe(
      "In project Garden fence",
    );
  });

  test("with neither, the note is left as it was", () => {
    expect(returnedNote({ note: "Ask about the gate.", dueOn: null, projectName: null })).toBe(
      "Ask about the gate.",
    );
  });

  test("a note with no room is left as it was", () => {
    const full = "x".repeat(noteLimit);
    expect(returnedNote({ note: full, dueOn: "2027-01-20", projectName: "Garden fence" })).toBe(
      full,
    );
  });
});

describe("compareReady", () => {
  test("overdue, then today, then later by day, then none", () => {
    const tasks = [
      { id: "none", readySince: "2026-12-01T09:00:00.000Z", dueOn: null },
      { id: "later", readySince: "2026-12-01T09:00:00.000Z", dueOn: "2026-12-21" },
      { id: "today", readySince: "2026-12-01T09:00:00.000Z", dueOn: today },
      { id: "overdue", readySince: "2026-12-01T09:00:00.000Z", dueOn: "2026-12-04" },
      { id: "sooner", readySince: "2026-12-01T09:00:00.000Z", dueOn: "2026-12-16" },
    ];
    expect([...tasks].sort(compareReady).map((task) => task.id)).toEqual([
      "overdue",
      "today",
      "sooner",
      "later",
      "none",
    ]);
  });

  test("on the same day, whichever became Ready first, then ID", () => {
    const first = { id: "b", readySince: "2026-12-13T09:00:00.000Z", dueOn: today };
    const second = { id: "a", readySince: "2026-12-13T09:00:05.000Z", dueOn: today };
    expect([second, first].sort(compareReady)).toEqual([first, second]);
  });
});
