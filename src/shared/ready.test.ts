import { describe, expect, test } from "vitest";
import { compareReady, groupByPlace } from "./ready.ts";

describe("compareReady", () => {
  test("whichever became Ready first is first", () => {
    const earlier = { id: "b", readySince: "2026-12-13T09:00:00.000Z", dueOn: null };
    const later = { id: "a", readySince: "2026-12-13T09:00:01.000Z", dueOn: null };
    expect([later, earlier].sort(compareReady)).toEqual([earlier, later]);
  });

  test("the same moment is settled by ID, so the order is always the same", () => {
    const at = "2026-12-13T09:00:00.000Z";
    const first = { id: "018f0000-0000-7000-8000-000000000000", readySince: at, dueOn: null };
    const second = { id: "018f0000-0000-7000-8000-000000000001", readySince: at, dueOn: null };
    expect([second, first].sort(compareReady)).toEqual([first, second]);
  });

  test("moments are compared as the text the server sends", () => {
    const a = { id: "a", readySince: "2026-12-13T09:00:00.000Z", dueOn: null };
    const b = { id: "b", readySince: "2026-12-13T09:00:00.001Z", dueOn: null };
    expect(compareReady(a, b)).toBeLessThan(0);
  });
});

describe("groupByPlace", () => {
  test("places keep their own order and empty ones are hidden", () => {
    const places = [
      { id: "computer", name: "Computer" },
      { id: "calls", name: "Calls" },
      { id: "home", name: "Home" },
    ];
    const tasks = [
      { id: "1", placeId: "home", readySince: "2026-12-13T09:00:00.000Z", dueOn: null },
      { id: "2", placeId: "computer", readySince: "2026-12-13T09:00:01.000Z", dueOn: null },
    ];
    expect(groupByPlace(places, tasks)).toEqual([
      { place: places[0], tasks: [tasks[1]] },
      { place: places[2], tasks: [tasks[0]] },
    ]);
  });

  test("within a place, the first Ready is at the top", () => {
    const places = [{ id: "home" }];
    const first = { id: "a", placeId: "home", readySince: "2026-12-13T09:00:00.000Z", dueOn: null };
    const second = {
      id: "b",
      placeId: "home",
      readySince: "2026-12-13T09:00:05.000Z",
      dueOn: null,
    };
    expect(groupByPlace(places, [second, first])[0]?.tasks).toEqual([first, second]);
  });
});
