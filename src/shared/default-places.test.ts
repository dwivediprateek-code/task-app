import { expect, test } from "vitest";
import { defaultPlaces } from "./default-places.ts";

test("R-004 every new account starts with five places, in order, ending with Anywhere", () => {
  expect(defaultPlaces.map((place) => place.name)).toEqual([
    "Computer",
    "Calls",
    "Errands",
    "Home",
    "Anywhere",
  ]);
  expect(defaultPlaces.map((place) => place.isAnywhere)).toEqual([
    false,
    false,
    false,
    false,
    true,
  ]);
  expect(new Set(defaultPlaces.map((place) => place.colour)).size).toBe(defaultPlaces.length);
  for (const place of defaultPlaces) expect(place.name.length).toBeLessThanOrEqual(20);
});
