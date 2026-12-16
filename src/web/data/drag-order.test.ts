import { describe, expect, test } from "vitest";
import { dropLineSlot, landingIndex, type RowBox, reorderItems } from "./drag-order.ts";

// Five rows, each 50px tall: [0..50], [50..100], [100..150], [150..200], [200..250].
const rows: RowBox[] = [
  { top: 0, bottom: 50 },
  { top: 50, bottom: 100 },
  { top: 100, bottom: 150 },
  { top: 150, bottom: 200 },
  { top: 200, bottom: 250 },
];
const listBox = { left: 10, right: 310, top: 0, bottom: 250 };

describe("drag-order", () => {
  test("computes landing index for every pointer height when dragging first row down", () => {
    // Midpoints of other rows: row 1 = 75, row 2 = 125, row 3 = 175, row 4 = 225.
    expect(landingIndex({ pointerY: 0, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(0);
    expect(landingIndex({ pointerY: 74, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(0);
    expect(landingIndex({ pointerY: 76, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(1);
    expect(landingIndex({ pointerY: 124, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(1);
    expect(landingIndex({ pointerY: 126, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(2);
    expect(landingIndex({ pointerY: 176, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(3);
    expect(landingIndex({ pointerY: 226, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(4);
    // Still within one row height (50px) below the list -> lands at end.
    expect(landingIndex({ pointerY: 299, pointerX: 50, rows, listBox, fromIndex: 0 })).toBe(4);
  });

  test("computes landing index when dragging last row up and middle row either way", () => {
    expect(landingIndex({ pointerY: 220, pointerX: 50, rows, listBox, fromIndex: 4 })).toBe(4);
    expect(landingIndex({ pointerY: 174, pointerX: 50, rows, listBox, fromIndex: 4 })).toBe(3);
    expect(landingIndex({ pointerY: 24, pointerX: 50, rows, listBox, fromIndex: 4 })).toBe(0);
    // Within one row height above the list -> lands at 0.
    expect(landingIndex({ pointerY: -49, pointerX: 50, rows, listBox, fromIndex: 4 })).toBe(0);

    // Middle row (index 2): midpoints of others are 25, 75, 175, 225.
    expect(landingIndex({ pointerY: 125, pointerX: 50, rows, listBox, fromIndex: 2 })).toBe(2);
    expect(landingIndex({ pointerY: 74, pointerX: 50, rows, listBox, fromIndex: 2 })).toBe(1);
    expect(landingIndex({ pointerY: 176, pointerX: 50, rows, listBox, fromIndex: 2 })).toBe(3);
  });

  test("returns null when pointer is more than one row height outside the list", () => {
    expect(landingIndex({ pointerY: -51, pointerX: 50, rows, listBox, fromIndex: 2 })).toBeNull();
    expect(landingIndex({ pointerY: 301, pointerX: 50, rows, listBox, fromIndex: 2 })).toBeNull();
    expect(landingIndex({ pointerY: 100, pointerX: -41, rows, listBox, fromIndex: 2 })).toBeNull();
    expect(landingIndex({ pointerY: 100, pointerX: 361, rows, listBox, fromIndex: 2 })).toBeNull();
  });

  test("dropLineSlot and reorderItems match", () => {
    expect(dropLineSlot(0, 2)).toBe(3);
    expect(dropLineSlot(3, 1)).toBe(1);
    expect(reorderItems(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(reorderItems(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });
});
