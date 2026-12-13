import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { cutAtCharacters, noteLimit, splitThought, wordsLimit } from "./split-thought.ts";
import { countCharacters } from "./text.ts";

const family = "👨‍👩‍👧‍👦";
const flag = "🇮🇳";
const accented = "e\u0301";

function firstLine(text: string): string {
  const lines = text.split(/\r\n|\r|\n/u);
  return (lines.find((line) => line.trim() !== "") ?? "").trim();
}

/** Where a person could see a new character begin, in code points from the start. */
function graphemeBoundaries(text: string): Set<number> {
  const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
  const boundaries = new Set<number>([0]);
  let at = 0;
  for (const { segment } of graphemes.segment(text)) {
    at += segment.length;
    boundaries.add(at);
  }
  return boundaries;
}

describe("AC-001.6 a thought keeps its first line and puts the rest in its note", () => {
  test("one line is the whole thought", () => {
    expect(splitThought("Call the plumber")).toEqual({
      kind: "thought",
      words: "Call the plumber",
      note: "",
    });
  });

  test("spaces around the thought go, spaces inside stay", () => {
    expect(splitThought("   call  the  plumber   ")).toEqual({
      kind: "thought",
      words: "call  the  plumber",
      note: "",
    });
  });

  test("the first line that isn't blank is the thought", () => {
    const text = "\n  \r\n  First line  \nSecond line\n\nThird ";
    expect(splitThought(text)).toEqual({
      kind: "thought",
      words: "First line",
      note: "Second line\n\nThird",
    });
  });

  test.each([
    ["Windows", "One\r\nTwo"],
    ["Mac", "One\rTwo"],
    ["Linux", "One\nTwo"],
  ])("%s line endings count as new lines", (_name, text) => {
    expect(splitThought(text)).toEqual({ kind: "thought", words: "One", note: "Two" });
  });

  test("blank input does nothing", () => {
    for (const text of ["", "   ", "\n\n", "\r\n \t\r\n"]) {
      expect(splitThought(text)).toEqual({ kind: "empty" });
    }
  });

  test("500 characters fit, 501 do not", () => {
    expect(splitThought("a".repeat(wordsLimit))).toEqual({
      kind: "thought",
      words: "a".repeat(wordsLimit),
      note: "",
    });
    expect(splitThought("a".repeat(wordsLimit + 1))).toEqual({
      kind: "thought",
      words: "a".repeat(wordsLimit),
      note: "a",
    });
  });

  test("the rest of a long first line and every later line make the note", () => {
    const text = `${"a".repeat(501)}\nsecond`;
    expect(splitThought(text)).toEqual({
      kind: "thought",
      words: "a".repeat(wordsLimit),
      note: "a\nsecond",
    });
  });

  test.each([
    ["a family", family],
    ["a flag", flag],
    ["an accented letter", accented],
  ])("%s straddling the cut moves whole into the note", (_name, character) => {
    const split = splitThought("a".repeat(wordsLimit - 1) + character);
    expect(split.kind).toBe("thought");
    if (split.kind !== "thought") return;
    expect(split.words).toBe("a".repeat(wordsLimit - 1));
    expect(split.note).toBe(character);
  });

  test("a character that fits at the end is kept whole", () => {
    const split = splitThought("a".repeat(wordsLimit - 2) + flag);
    expect(split.kind).toBe("thought");
    if (split.kind !== "thought") return;
    expect(split.words).toBe("a".repeat(wordsLimit - 2) + flag);
    expect(split.note).toBe("");
  });

  test("a note at its limit is kept, one more is refused with how much to remove", () => {
    const fits = splitThought(`words\n${"n".repeat(noteLimit)}`);
    expect(fits.kind).toBe("thought");

    const tooLong = splitThought(`words\n${"n".repeat(noteLimit + 7)}`);
    expect(tooLong).toEqual({ kind: "too_long", remove: 7 });
  });

  test("cutAtCharacters never goes past the limit", () => {
    expect(cutAtCharacters("abc", 2)).toEqual(["ab", "c"]);
    expect(cutAtCharacters(family, 3)).toEqual(["", family]);
  });
});

describe("AC-001.6 no word is lost and every limit holds", () => {
  test("whatever is typed comes back as the thought and its note", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const split = splitThought(text);
        if (split.kind !== "thought") return;
        const kept = (value: string) => value.replace(/\s/gu, "");
        expect(kept(split.words + split.note)).toBe(kept(text));
      }),
    );
  });

  test("the thought is never empty, never over 500 characters, with no ends to trim", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        const split = splitThought(text);
        if (split.kind !== "thought") return;
        expect(countCharacters(split.words)).toBeGreaterThan(0);
        expect(countCharacters(split.words)).toBeLessThanOrEqual(wordsLimit);
        expect(split.words).toBe(split.words.trim());
        expect(countCharacters(split.note)).toBeLessThanOrEqual(noteLimit);
      }),
    );
  });

  test("the thought stops where a person sees a character begin", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme" }), (text) => {
        const split = splitThought(text);
        if (split.kind !== "thought") return;
        const line = firstLine(text);
        expect(line.startsWith(split.words)).toBe(true);
        expect(graphemeBoundaries(line).has(split.words.length)).toBe(true);
      }),
    );
  });
});
