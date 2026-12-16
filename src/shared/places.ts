import { countCharacters } from "./text.ts";

/** R-004: the eight place colours, in the order of specs/product/screens.md. */
export const placeColours = [
  "blue",
  "green",
  "yellow",
  "coral",
  "lilac",
  "pink",
  "aqua",
  "sand",
] as const;

export type PlaceColour = (typeof placeColours)[number];

export const maxPlaces = 8;
export const maxPlaceNameLength = 20;

const labels: Record<PlaceColour, string> = {
  blue: "Blue",
  green: "Green",
  yellow: "Yellow",
  coral: "Coral",
  lilac: "Lilac",
  pink: "Pink",
  aqua: "Aqua",
  sand: "Sand",
};

export type Place = {
  id: string;
  name: string;
  colour: PlaceColour;
  isAnywhere: boolean;
};

export function isPlaceColour(value: unknown): value is PlaceColour {
  return typeof value === "string" && (placeColours as readonly string[]).includes(value);
}

/** Capitalised colour name for labels and swatches ("Blue"). */
export function colourLabel(colour: PlaceColour): string {
  return labels[colour];
}

/** Lowercase colour name for sentences ("Calls is now blue."). */
export function colourWord(colour: PlaceColour): string {
  return colour;
}

/** First colour in screens.md order that no existing place uses. */
export function firstFreeColour(used: readonly string[]): PlaceColour | null {
  const taken = new Set(used);
  return placeColours.find((colour) => !taken.has(colour)) ?? null;
}

export type PlaceNameCheck =
  | { ok: true; name: string }
  | { ok: false; code: "name_empty" | "name_too_long" };

/** AC-009.2: drop spaces at either end, require 1 to 20 code points. */
export function validatePlaceName(raw: string): PlaceNameCheck {
  const trimmed = raw.trim();
  const length = countCharacters(trimmed);
  if (length === 0) return { ok: false, code: "name_empty" };
  if (length > maxPlaceNameLength) return { ok: false, code: "name_too_long" };
  return { ok: true, name: trimmed };
}
