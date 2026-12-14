import { describe, expect, test } from "vitest";
import {
  checkProject,
  compareProjects,
  deleteQuestion,
  doneWhenLimit,
  finishQuestion,
  hiddenInLater,
  isStuck,
  leftProject,
  orderProjects,
  projectLine,
  projectNameLimit,
  suggestedName,
} from "./projects.ts";

const active = { state: "active" as const, ready: 0, withOthers: 0, comingBack: 0 };

describe("isStuck", () => {
  test("AC-004.5 an active project with nothing moving it is stuck", () => {
    expect(isStuck(active)).toBe(true);
  });

  test("AC-004.5 any Ready, With others or coming back task stops it being stuck", () => {
    expect(isStuck({ ...active, ready: 1 })).toBe(false);
    expect(isStuck({ ...active, withOthers: 1 })).toBe(false);
    expect(isStuck({ ...active, comingBack: 1 })).toBe(false);
  });

  test("AC-004.5 a project in Later, Done or Trash is never stuck", () => {
    for (const state of ["later", "finished", "trashed"] as const) {
      expect(isStuck({ ...active, state })).toBe(false);
    }
  });

  test("AC-004.5 a project with no tasks, or only Later and Done ones, is stuck", () => {
    // Later and Done tasks aren't counted at all, so the counts stay 0.
    expect(isStuck(active)).toBe(true);
  });
});

describe("projectLine", () => {
  test("AC-004.5 stuck says so in words", () => {
    expect(projectLine(active)).toBe("Stuck: no next step");
  });

  test("AC-004.5 Ready tasks come before With others, and count in words", () => {
    expect(projectLine({ ...active, ready: 1, withOthers: 1 })).toBe("1 ready");
    expect(projectLine({ ...active, ready: 2, withOthers: 1 })).toBe("2 ready");
    expect(projectLine({ ...active, withOthers: 1 })).toBe("1 with others");
    expect(projectLine({ ...active, withOthers: 3 })).toBe("3 with others");
  });

  test("AC-004.5 a project waiting for a date has no line until 005", () => {
    expect(projectLine({ ...active, comingBack: 2 })).toBe("2 coming back");
    expect(projectLine({ ...active, comingBack: 1 })).toBe("1 coming back");
  });
});

describe("compareProjects", () => {
  test("AC-004.1 stuck ones come first", () => {
    const stuck = { id: "b", name: "Zebra", stuck: true };
    const moving = { id: "a", name: "Apple", stuck: false };
    expect([moving, stuck].sort(compareProjects)).toEqual([stuck, moving]);
  });

  test("AC-004.1 then by name ignoring case, then by ID", () => {
    const rows = [
      { id: "3", name: "banana", stuck: false },
      { id: "2", name: "Apple", stuck: false },
      { id: "1", name: "apple", stuck: false },
    ];
    expect(rows.sort(compareProjects).map((row) => row.id)).toEqual(["1", "2", "3"]);
  });

  test("AC-004.1 two projects may share a name", () => {
    const rows = [
      { id: "b", name: "Same", stuck: false },
      { id: "a", name: "Same", stuck: false },
    ];
    expect(rows.sort(compareProjects).map((row) => row.id)).toEqual(["a", "b"]);
  });
});

describe("orderProjects", () => {
  test("AC-004.7 the stuck one comes first, even when it is last by name", () => {
    const rows = [
      { id: "a", name: "Apple", ready: 2, withOthers: 0, comingBack: 0 },
      { id: "z", name: "Zebra", ready: 0, withOthers: 0, comingBack: 0 },
    ];
    expect(orderProjects(rows).map((row) => row.id)).toEqual(["z", "a"]);
  });

  test("AC-004.7 it leaves the caller's list alone", () => {
    const rows = [
      { id: "a", name: "Apple", ready: 0, withOthers: 0, comingBack: 0 },
      { id: "b", name: "Banana", ready: 1, withOthers: 0, comingBack: 0 },
    ];
    orderProjects(rows);
    expect(rows.map((row) => row.id)).toEqual(["a", "b"]);
  });

  test("AC-004.7 a project with work with others isn't stuck, so it sorts by name", () => {
    const rows = [
      { id: "a", name: "Zebra", ready: 0, withOthers: 1, comingBack: 0 },
      { id: "b", name: "Apple", ready: 0, withOthers: 0, comingBack: 0 },
    ];
    expect(orderProjects(rows).map((row) => row.id)).toEqual(["b", "a"]);
  });
});

describe("checkProject", () => {
  test("AC-004.1 the name and Done when are trimmed and kept on one line", () => {
    const check = checkProject({ name: "  Move\n house  ", doneWhen: " Every room\n is done " });
    expect(check.name).toBe("Move house");
    expect(check.doneWhen).toBe("Every room is done");
    expect(check.fields).toEqual({});
  });

  test("AC-004.1 the name is required", () => {
    expect(checkProject({ name: "   ", doneWhen: "" }).fields).toEqual({ name: "missing" });
  });

  test("AC-004.1 both limits count characters, not bytes", () => {
    expect(checkProject({ name: "n".repeat(projectNameLimit), doneWhen: "" }).fields).toEqual({});
    expect(checkProject({ name: "n".repeat(projectNameLimit + 1), doneWhen: "" }).fields).toEqual({
      name: "too_long",
    });
    expect(checkProject({ name: "😀".repeat(projectNameLimit + 1), doneWhen: "" }).fields).toEqual({
      name: "too_long",
    });
    expect(
      checkProject({ name: "Move house", doneWhen: "d".repeat(doneWhenLimit) }).fields,
    ).toEqual({});
    expect(
      checkProject({ name: "Move house", doneWhen: "😀".repeat(doneWhenLimit + 1) }).fields,
    ).toEqual({ doneWhen: "too_long" });
  });

  test("AC-004.1 it says how many characters to remove", () => {
    const check = checkProject({
      name: "n".repeat(projectNameLimit + 2),
      doneWhen: "d".repeat(doneWhenLimit + 3),
    });
    expect(check.removeName).toBe(2);
    expect(check.removeDoneWhen).toBe(3);
    expect(checkProject({ name: "Move house", doneWhen: "" }).removeName).toBe(0);
  });
});

describe("suggestedName", () => {
  test("AC-004.4 it takes the first 120 characters of the original words", () => {
    expect(suggestedName("Call the plumber")).toBe("Call the plumber");
    expect(suggestedName("a".repeat(150))).toBe("a".repeat(projectNameLimit));
  });

  test("AC-004.4 it counts code points, so an emoji is never cut in half", () => {
    expect(suggestedName("😀".repeat(projectNameLimit + 5))).toBe("😀".repeat(projectNameLimit));
  });

  test("AC-004.4 line breaks become spaces", () => {
    expect(suggestedName("Call the\nplumber")).toBe("Call the plumber");
  });
});

describe("questions and messages", () => {
  test("AC-004.8 finishing counts the tasks still open", () => {
    expect(finishQuestion(1)).toBe("1 task is still open.");
    expect(finishQuestion(3)).toBe("3 tasks are still open.");
  });

  test("AC-004.10 a delete says how many tasks, and how many are done", () => {
    expect(deleteQuestion(1, 0)).toBe("It has 1 task, and it isn't done.");
    expect(deleteQuestion(1, 1)).toBe("It has 1 task, and it's done.");
    expect(deleteQuestion(2, 0)).toBe("It has 2 tasks, and none are done.");
    expect(deleteQuestion(2, 1)).toBe("It has 2 tasks, and 1 is done.");
    expect(deleteQuestion(2, 2)).toBe("It has 2 tasks, and 2 are done.");
  });

  test("AC-004.9 a hidden task says which Later project hides it", () => {
    expect(hiddenInLater("Garden fence")).toBe(
      "It's in Garden fence, which is in Later, so it's hidden until you make that active.",
    );
  });

  test("AC-004.8 and AC-004.10 a task that left says whether its project is finished or in Trash", () => {
    expect(leftProject("Garden fence", "done")).toBe("It left Garden fence, which is finished.");
    expect(leftProject("Garden fence", "trashed")).toBe("It left Garden fence, which is in Trash.");
  });
});
