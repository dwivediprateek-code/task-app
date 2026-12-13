import { countCharacters } from "./text.ts";

export const wordsLimit = 500;
export const noteLimit = 10_000;

export type SplitThought =
  | { kind: "empty" }
  | { kind: "too_long"; remove: number }
  | { kind: "thought"; words: string; note: string };

// What a person sees as one character: a flag, a family, an accented letter.
const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

/** Splits at a whole character, so an emoji or accented letter is never cut in half. */
export function cutAtCharacters(text: string, limit: number): [head: string, tail: string] {
  let head = "";
  let used = 0;
  for (const { segment } of graphemes.segment(text)) {
    const size = countCharacters(segment);
    if (used + size > limit) break;
    head += segment;
    used += size;
  }
  return [head, text.slice(head.length)];
}

/**
 * R-003 and AC-001.6: the first line that isn't blank becomes the thought, up to 500 characters.
 * The rest becomes the note. Nothing is added when the note would pass its limit.
 */
export function splitThought(text: string): SplitThought {
  const lines = text.split(/\r\n|\r|\n/u);
  const first = lines.findIndex((line) => line.trim() !== "");
  if (first === -1) return { kind: "empty" };

  const [head, restOfFirst] = cutAtCharacters((lines[first] ?? "").trim(), wordsLimit);
  const words = head.trim();
  const note = [restOfFirst, ...lines.slice(first + 1)].join("\n").trim();

  const noteSize = countCharacters(note);
  if (noteSize > noteLimit) return { kind: "too_long", remove: noteSize - noteLimit };

  return { kind: "thought", words, note };
}
