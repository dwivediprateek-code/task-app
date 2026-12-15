import { describe, expect, test } from "vitest";
import {
  colourLabel,
  colourWord,
  firstFreeColour,
  isPlaceColour,
  maxPlaces,
  placeColours,
  validatePlaceName,
} from "./places.ts";

describe("place rules", () => {
  test("eight known colours in screens.md order", () => {
    expect(placeColours).toEqual([
      "blue",
      "green",
      "yellow",
      "coral",
      "lilac",
      "pink",
      "aqua",
      "sand",
    ]);
    expect(maxPlaces).toBe(8);
    expect(isPlaceColour("blue")).toBe(true);
    expect(isPlaceColour("sand")).toBe(true);
    expect(isPlaceColour("purple")).toBe(false);
    expect(isPlaceColour("")).toBe(false);
    expect(colourLabel("coral")).toBe("Coral");
    expect(colourWord("coral")).toBe("coral");
  });

  test("firstFreeColour picks the first unused colour in order, or null when full", () => {
    expect(firstFreeColour(["blue", "green", "yellow", "coral", "lilac"])).toBe("pink");
    expect(firstFreeColour(["blue", "yellow"])).toBe("green");
    expect(firstFreeColour([...placeColours])).toBeNull();
  });

  test("validatePlaceName trims ends, rejects empty and over 20 code points", () => {
    expect(validatePlaceName("  Office  ")).toEqual({ ok: true, name: "Office" });
    expect(validatePlaceName("")).toEqual({ ok: false, code: "name_empty" });
    expect(validatePlaceName("   \t\n  ")).toEqual({ ok: false, code: "name_empty" });
    expect(validatePlaceName("a".repeat(20))).toEqual({ ok: true, name: "a".repeat(20) });
    expect(validatePlaceName(`  ${"a".repeat(20)}  `)).toEqual({ ok: true, name: "a".repeat(20) });
    expect(validatePlaceName("a".repeat(21))).toEqual({ ok: false, code: "name_too_long" });
    // Emoji counts as 1 code point each, not 2 UTF-16 units.
    expect(validatePlaceName("🏡".repeat(20))).toEqual({ ok: true, name: "🏡".repeat(20) });
    expect(validatePlaceName("🏡".repeat(21))).toEqual({ ok: false, code: "name_too_long" });
  });
});
