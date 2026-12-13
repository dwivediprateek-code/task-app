import { noteLimit, wordsLimit } from "./split-thought.ts";
import { countCharacters } from "./text.ts";

export type CardFields = {
  words?: "missing" | "too_long";
  placeId?: "missing";
};

export type CardCheck = {
  /** Empty when the card can be filed. */
  fields: CardFields;
  /** How many characters to remove from the first step, or 0. */
  remove: number;
};

/** A first step is one line: line breaks and the spaces around them become one space. */
export function oneLine(text: string): string {
  return text.replace(/\s*(?:\r\n|\r|\n)+\s*/gu, " ").trim();
}

/** AC-002.2: both screens use this, so the card and the server refuse the same things. */
export function checkCard({
  words,
  placeId,
}: {
  words: string;
  placeId: string | null | undefined;
}): CardCheck {
  const line = oneLine(words);
  const size = countCharacters(line);
  const fields: CardFields = {};
  if (line === "") fields.words = "missing";
  else if (size > wordsLimit) fields.words = "too_long";
  if (!placeId) fields.placeId = "missing";
  return { fields, remove: Math.max(0, size - wordsLimit) };
}

export type KeptNote = { ok: true; note: string } | { ok: false; code: "too_long"; remove: number };

/**
 * AC-002.3: when the first step changed, the original words start the note, then a blank line,
 * then the note it already had. Spaces around the words don't count as a change.
 */
export function keepOriginal({
  original,
  words,
  note,
}: {
  original: string;
  words: string;
  note: string;
}): KeptNote {
  if (oneLine(words) === oneLine(original)) return { ok: true, note };
  const kept = note === "" ? oneLine(original) : `${oneLine(original)}\n\n${note}`;
  const size = countCharacters(kept);
  if (size > noteLimit) return { ok: false, code: "too_long", remove: size - noteLimit };
  return { ok: true, note: kept };
}
