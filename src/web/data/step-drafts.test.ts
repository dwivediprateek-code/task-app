import { describe, expect, test } from "vitest";
import { createStepDrafts, sendableStep } from "./step-drafts.ts";

describe("an unfinished step", () => {
  test("words, place and name are kept per project", () => {
    const drafts = createStepDrafts();
    drafts.setWords("project-1", "Book a van");
    drafts.setPlace("project-1", "place-1");
    drafts.setWords("project-2", "Pack boxes");
    expect(drafts.get("project-1")).toEqual({
      words: "Book a van",
      placeId: "place-1",
      withWhom: "",
      who: "me",
    });
    expect(drafts.get("project-2")).toEqual({
      words: "Pack boxes",
      placeId: null,
      withWhom: "",
      who: "me",
    });
  });

  test("switching who keeps both sides, and only the chosen one is sent", () => {
    const drafts = createStepDrafts();
    drafts.setWords("project-1", "Book a van");
    drafts.setPlace("project-1", "place-1");
    drafts.setWithWhom("project-1", "Sam");
    drafts.setWho("project-1", "someone");

    expect(drafts.get("project-1")).toEqual({
      words: "Book a van",
      placeId: "place-1",
      withWhom: "Sam",
      who: "someone",
    });
    expect(sendableStep(drafts.get("project-1"))).toEqual({ words: "Book a van", withWhom: "Sam" });

    drafts.setWho("project-1", "me");
    expect(sendableStep(drafts.get("project-1"))).toEqual({
      words: "Book a van",
      placeId: "place-1",
    });
  });

  test("adding the step clears only that project's draft", () => {
    const drafts = createStepDrafts();
    drafts.setWords("project-1", "Book a van");
    drafts.setWords("project-2", "Pack boxes");
    drafts.clear("project-1");
    expect(drafts.get("project-1")).toEqual({
      words: "",
      placeId: null,
      withWhom: "",
      who: "me",
    });
    expect(drafts.get("project-2").words).toBe("Pack boxes");
  });

  test("signing out forgets every draft", () => {
    const drafts = createStepDrafts();
    drafts.setWords("project-1", "Book a van");
    drafts.forget();
    expect(drafts.get("project-1").words).toBe("");
  });

  test("listeners hear about a change once", () => {
    const drafts = createStepDrafts();
    let heard = 0;
    const stop = drafts.subscribe(() => {
      heard += 1;
    });
    drafts.setWords("project-1", "B");
    drafts.setPlace("project-1", "place-1");
    stop();
    drafts.setWords("project-1", "Bo");
    expect(heard).toBe(2);
  });
});
