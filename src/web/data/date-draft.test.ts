import { describe, expect, test } from "vitest";
import {
  checkDraft,
  type DateDraft,
  emptyDraft,
  setBringBack,
  setDue,
  settle,
} from "./date-draft.ts";

const today = "2026-12-14";

function draft(over: Partial<DateDraft>): DateDraft {
  return { ...emptyDraft(), ...over };
}

describe("setDue and setBringBack", () => {
  test("a day and a half-typed day are kept as they were typed", () => {
    const typed = setDue(emptyDraft(), "2026-12-20", false);
    expect(typed).toMatchObject({ due: "2026-12-20", dueBad: false, lastChanged: "due" });
    const half = setDue(typed, "", true);
    expect(half).toMatchObject({ due: "", dueBad: true, lastChanged: "due" });
  });

  test("setting a bring back day clears the message about one taken away", () => {
    const after = setBringBack(draft({ droppedBringBack: "2027-01-10" }), "2026-12-24", false);
    expect(after).toMatchObject({
      bringBack: "2026-12-24",
      bringBackBad: false,
      lastChanged: "bringBack",
      droppedBringBack: null,
    });
  });
});

describe("settle", () => {
  test("a due date moved before the bring back day takes it away, and remembers it", () => {
    const settled = settle(
      draft({ due: "2027-01-05", bringBack: "2027-01-10", lastChanged: "due" }),
    );
    expect(settled).toMatchObject({
      due: "2027-01-05",
      bringBack: "",
      bringBackBad: false,
      droppedBringBack: "2027-01-10",
    });
  });

  test("the same day, or a due date after it, keeps both", () => {
    const same = draft({ due: "2027-01-10", bringBack: "2027-01-10", lastChanged: "due" });
    expect(settle(same)).toEqual(same);
    const after = draft({ due: "2027-01-20", bringBack: "2027-01-10", lastChanged: "due" });
    expect(settle(after)).toEqual(after);
  });

  test("it only settles after the due date changed last", () => {
    const changedBack = draft({
      due: "2027-01-05",
      bringBack: "2027-01-10",
      lastChanged: "bringBack",
    });
    expect(settle(changedBack)).toEqual(changedBack);
    expect(settle(draft({ due: "2027-01-05", bringBack: "2027-01-10" }))).toEqual(
      draft({ due: "2027-01-05", bringBack: "2027-01-10" }),
    );
  });

  test("a half-typed or missing day is left alone, so nothing is lost silently", () => {
    const half = draft({
      due: "2027-01-05",
      bringBack: "",
      bringBackBad: true,
      lastChanged: "due",
    });
    expect(settle(half)).toEqual(half);
    const badDue = draft({
      due: "",
      dueBad: true,
      bringBack: "2027-01-10",
      lastChanged: "due",
    });
    expect(settle(badDue)).toEqual(badDue);
  });
});

describe("checkDraft", () => {
  test("nothing typed is fine", () => {
    expect(checkDraft(emptyDraft(), { today, allowBringBack: true })).toEqual({});
  });

  test("a half-typed day is not a day, and nothing is saved as none", () => {
    expect(checkDraft(draft({ due: "", dueBad: true }), { today, allowBringBack: true })).toEqual({
      dueOn: "not_a_day",
    });
    expect(
      checkDraft(draft({ bringBack: "", bringBackBad: true }), {
        today,
        allowBringBack: true,
      }),
    ).toEqual({ bringBackOn: "not_a_day" });
  });

  test("the server's refusals, word for word", () => {
    expect(checkDraft(draft({ due: "2027-02-29" }), { today, allowBringBack: true })).toEqual({
      dueOn: "not_a_day",
    });
    expect(checkDraft(draft({ bringBack: today }), { today, allowBringBack: true })).toEqual({
      bringBackOn: "not_future",
    });
    expect(
      checkDraft(draft({ due: "2026-12-20", bringBack: "2026-12-24" }), {
        today,
        allowBringBack: true,
      }),
    ).toEqual({ bringBackOn: "after_due" });
  });

  test("without bring back, that field is ignored, half-typed or not", () => {
    expect(
      checkDraft(draft({ bringBack: "", bringBackBad: true }), {
        today,
        allowBringBack: false,
      }),
    ).toEqual({});
    expect(checkDraft(draft({ bringBack: today }), { today, allowBringBack: false })).toEqual({});
  });
});
