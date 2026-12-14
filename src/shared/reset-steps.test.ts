import { describe, expect, test } from "vitest";
import type { ProjectLine } from "./projects.ts";
import {
  becameStuck,
  chooseLater,
  currentStep,
  groupTwoWeeks,
  redoResults,
  stepTitles,
  type WeekTask,
} from "./reset-steps.ts";

const today = "2026-12-14";

describe("stepTitles", () => {
  test("there are five, in order", () => {
    expect(stepTitles).toHaveLength(5);
    expect(stepTitles[0]).toBe("Sort every loose end");
    expect(stepTitles[4]).toBe("Look through Later");
  });
});

describe("currentStep", () => {
  test("is the first step still to do", () => {
    expect(currentStep(["to_do", "to_do", "to_do", "to_do", "to_do"])).toBe(1);
    expect(currentStep(["clear", "to_do", "to_do", "to_do", "to_do"])).toBe(2);
    expect(currentStep(["nothing", "clear", "to_do", "to_do", "to_do"])).toBe(3);
    expect(currentStep(["clear", "clear", "clear", "to_do", "to_do"])).toBe(4);
    expect(currentStep(["clear", "nothing", "clear", "clear", "to_do"])).toBe(5);
  });

  test("nothing counts as clear, and skip waits for the question", () => {
    expect(currentStep(["clear", "nothing", "clear", "nothing", "clear"])).toBeNull();
    expect(currentStep(["clear", "skipped", "clear", "nothing", "clear"])).toBe("skipped");
    expect(currentStep(["skipped", "skipped", "to_do", "clear", "clear"])).toBe(3);
  });

  test("redo puts every skipped step back in order", () => {
    expect(redoResults(["clear", "skipped", "nothing", "skipped", "clear"])).toEqual([
      "clear",
      "to_do",
      "nothing",
      "to_do",
      "clear",
    ]);
    expect(currentStep(redoResults(["clear", "skipped", "nothing", "skipped", "clear"]))).toBe(2);
  });
});

function task(over: Partial<Omit<WeekTask, "day">> & { id: string }): Omit<WeekTask, "day"> {
  return {
    words: `Task ${over.id}`,
    state: "ready",
    withWhom: null,
    projectName: null,
    dueOn: null,
    bringBackOn: null,
    doneOn: null,
    ...over,
  };
}

describe("groupTwoWeeks", () => {
  test("the done group runs from this day last week to today, newest first", () => {
    const rows = groupTwoWeeks(
      [
        task({ id: "a", state: "done", doneOn: "2026-12-07" }),
        task({ id: "b", state: "done", doneOn: "2026-12-14" }),
        task({ id: "c", state: "done", doneOn: "2026-12-06" }),
        task({ id: "d", state: "done", doneOn: "2026-12-10" }),
      ],
      today,
    );
    expect(rows.done.map((row) => row.id)).toEqual(["b", "d", "a"]);
    expect(rows.overdue).toEqual([]);
    expect(rows.ahead).toEqual([]);
  });

  test("overdue is everything due before today, oldest first", () => {
    const rows = groupTwoWeeks(
      [
        task({ id: "a", dueOn: "2026-12-13" }),
        task({ id: "b", dueOn: "2026-12-01" }),
        task({ id: "c", dueOn: "2026-12-14" }),
      ],
      today,
    );
    expect(rows.overdue.map((row) => row.id)).toEqual(["b", "a"]);
    expect(rows.ahead.map((row) => row.id)).toEqual(["c"]);
  });

  test("ahead runs from today to this day next week, by the earlier of the two dates", () => {
    const rows = groupTwoWeeks(
      [
        task({ id: "a", dueOn: "2026-12-21" }),
        task({ id: "b", bringBackOn: "2026-12-15" }),
        task({ id: "c", dueOn: "2026-12-18", bringBackOn: "2026-12-16" }),
        task({ id: "d", dueOn: "2026-12-22" }),
        task({ id: "e", bringBackOn: "2026-12-21" }),
      ],
      today,
    );
    expect(rows.ahead.map((row) => [row.id, row.day])).toEqual([
      ["b", "2026-12-15"],
      ["c", "2026-12-16"],
      ["a", "2026-12-21"],
      ["e", "2026-12-21"],
    ]);
    expect(rows.ahead[1]).toMatchObject({ dueOn: "2026-12-18", bringBackOn: "2026-12-16" });
  });

  test("a task that is overdue and coming back shows once, under the overdue day", () => {
    const rows = groupTwoWeeks(
      [task({ id: "a", dueOn: "2026-12-01", bringBackOn: "2026-12-16" })],
      today,
    );
    expect(rows.overdue).toHaveLength(1);
    expect(rows.overdue[0]).toMatchObject({ id: "a", day: "2026-12-01" });
    expect(rows.ahead).toEqual([]);
  });

  test("AC-006.4 a day it already came back on doesn't hide the day it is due", () => {
    const rows = groupTwoWeeks(
      [
        task({ id: "a", dueOn: "2026-12-16", bringBackOn: "2026-12-11" }),
        task({ id: "b", bringBackOn: "2026-12-11" }),
        task({ id: "c", dueOn: "2026-12-14", bringBackOn: "2026-12-14" }),
      ],
      today,
    );
    expect(rows.ahead.map((row) => [row.id, row.day, row.bringBackOn])).toEqual([
      ["c", "2026-12-14", "2026-12-14"],
      ["a", "2026-12-16", null],
    ]);
    expect(rows.overdue).toEqual([]);
  });

  test("a day it already came back on isn't shown on overdue or done tasks either", () => {
    const rows = groupTwoWeeks(
      [
        task({ id: "late", dueOn: "2026-12-12", bringBackOn: "2026-12-10" }),
        task({ id: "done", state: "done", doneOn: "2026-12-13", bringBackOn: "2026-12-10" }),
      ],
      today,
    );
    expect(rows.overdue[0]?.bringBackOn).toBeNull();
    expect(rows.done[0]?.bringBackOn).toBeNull();
  });

  test("with others, Later and no-date tasks are grouped too", () => {
    const rows = groupTwoWeeks(
      [
        task({ id: "a", state: "with_others", withWhom: "Sam", dueOn: "2026-12-16" }),
        task({ id: "b", state: "later", bringBackOn: "2026-12-17" }),
        task({ id: "c" }),
      ],
      today,
    );
    expect(rows.ahead.map((row) => row.id)).toEqual(["a", "b"]);
    expect(rows.overdue).toEqual([]);
    expect(rows.done).toEqual([]);
  });

  test("both edges are 7 days", () => {
    const rows = groupTwoWeeks(
      [
        task({ id: "done-in", state: "done", doneOn: "2026-12-07" }),
        task({ id: "done-out", state: "done", doneOn: "2026-12-06" }),
        task({ id: "ahead-in", dueOn: "2026-12-21" }),
        task({ id: "ahead-out", dueOn: "2026-12-22" }),
        task({ id: "back-in", bringBackOn: "2026-12-21" }),
        task({ id: "back-out", bringBackOn: "2026-12-22" }),
      ],
      today,
    );
    expect(rows.done.map((row) => row.id)).toEqual(["done-in"]);
    expect(rows.ahead.map((row) => row.id)).toEqual(["ahead-in", "back-in"]);
  });

  test("ties use the ID so two devices agree", () => {
    const rows = groupTwoWeeks(
      [task({ id: "b", dueOn: "2026-12-15" }), task({ id: "a", dueOn: "2026-12-15" })],
      today,
    );
    expect(rows.ahead.map((row) => row.id)).toEqual(["a", "b"]);
  });
});

function project(over: Partial<ProjectLine> & { state: ProjectLine["state"] }): ProjectLine {
  return { ready: 0, withOthers: 0, comingBack: 0, ...over };
}

describe("becameStuck", () => {
  test("an active project that just lost its last next step", () => {
    expect(
      becameStuck({
        before: project({ state: "active", ready: 1 }),
        after: project({ state: "active" }),
      }),
    ).toBe(true);
  });

  test("a project that just became active and is stuck", () => {
    expect(
      becameStuck({ before: project({ state: "later" }), after: project({ state: "active" }) }),
    ).toBe(true);
    expect(
      becameStuck({ before: project({ state: "finished" }), after: project({ state: "active" }) }),
    ).toBe(true);
  });

  test("one already stuck is not asked about again", () => {
    expect(
      becameStuck({ before: project({ state: "active" }), after: project({ state: "active" }) }),
    ).toBe(false);
  });

  test("not stuck now, or no longer active, or still has a next step", () => {
    expect(
      becameStuck({
        before: project({ state: "active" }),
        after: project({ state: "active", ready: 1 }),
      }),
    ).toBe(false);
    expect(
      becameStuck({
        before: project({ state: "active", ready: 1 }),
        after: project({ state: "finished" }),
      }),
    ).toBe(false);
    expect(
      becameStuck({
        before: project({ state: "active" }),
        after: project({ state: "active", withOthers: 1 }),
      }),
    ).toBe(false);
    expect(
      becameStuck({
        before: project({ state: "active" }),
        after: project({ state: "active", comingBack: 1 }),
      }),
    ).toBe(false);
  });
});

describe("chooseLater", () => {
  const since = "2026-12-13T10:00:00.000Z";

  test("never looked at first, then longest ago, then oldest caught, then ID", () => {
    const chosen = chooseLater(
      [
        {
          kind: "task",
          id: "looked-old",
          lastLookedAt: "2026-12-05T00:00:00.000Z",
          caughtAt: "2026-11-01",
        },
        {
          kind: "task",
          id: "looked-new",
          lastLookedAt: "2026-12-10T00:00:00.000Z",
          caughtAt: "2026-11-01",
        },
        { kind: "task", id: "never-b", lastLookedAt: null, caughtAt: "2026-12-02" },
        { kind: "task", id: "never-a", lastLookedAt: null, caughtAt: "2026-12-01" },
        { kind: "project", id: "never-c", lastLookedAt: null, caughtAt: "2026-12-01" },
      ],
      since,
    );
    expect(chosen.map((one) => one.id)).toEqual([
      "never-a",
      "never-c",
      "never-b",
      "looked-old",
      "looked-new",
    ]);
  });

  test("anything looked at since the reset started is left out", () => {
    const chosen = chooseLater(
      [
        {
          kind: "task",
          id: "looked-since",
          lastLookedAt: "2026-12-13T11:00:00.000Z",
          caughtAt: "2026-11-01",
        },
        {
          kind: "task",
          id: "looked-before",
          lastLookedAt: "2026-12-13T09:00:00.000Z",
          caughtAt: "2026-11-01",
        },
      ],
      since,
    );
    expect(chosen.map((one) => one.id)).toEqual(["looked-before"]);
  });

  test("at most 10, and never more", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      kind: "task" as const,
      id: `task-${String(index).padStart(2, "0")}`,
      lastLookedAt: null,
      caughtAt: `2026-12-${String(index + 1).padStart(2, "0")}`,
    }));
    expect(chooseLater(many, since)).toHaveLength(10);
    expect(chooseLater(many, since)[9]?.id).toBe("task-09");
  });
});
