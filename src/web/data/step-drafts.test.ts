import { describe, expect, test } from "vitest";
import { createStepDrafts } from "./step-drafts.ts";

describe("an unfinished step", () => {
  test("words and place are kept per project", () => {
    const drafts = createStepDrafts();
    drafts.setWords("project-1", "Book a van");
    drafts.setPlace("project-1", "place-1");
    drafts.setWords("project-2", "Pack boxes");
    expect(drafts.get("project-1")).toEqual({ words: "Book a van", placeId: "place-1" });
    expect(drafts.get("project-2")).toEqual({ words: "Pack boxes", placeId: null });
  });

  test("adding the step clears only that project's draft", () => {
    const drafts = createStepDrafts();
    drafts.setWords("project-1", "Book a van");
    drafts.setWords("project-2", "Pack boxes");
    drafts.clear("project-1");
    expect(drafts.get("project-1")).toEqual({ words: "", placeId: null });
    expect(drafts.get("project-2")).toEqual({ words: "Pack boxes", placeId: null });
  });

  test("signing out forgets every draft", () => {
    const drafts = createStepDrafts();
    drafts.setWords("project-1", "Book a van");
    drafts.forget();
    expect(drafts.get("project-1")).toEqual({ words: "", placeId: null });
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
