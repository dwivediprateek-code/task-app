import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { checkCard, keepOriginal, oneLine } from "./sort-card.ts";
import { wordsLimit } from "./split-thought.ts";
import { countCharacters } from "./text.ts";

describe("oneLine", () => {
  test("line breaks and the spaces around them become one space, then trim", () => {
    expect(oneLine("  call \n the   plumber \r\n tomorrow  ")).toBe("call the   plumber tomorrow");
    expect(oneLine("\n\nfirst\n\n")).toBe("first");
  });
});

describe("checkCard", () => {
  test("a first step and a place are both required", () => {
    expect(checkCard({ words: "", placeId: null }).fields).toEqual({
      words: "missing",
      placeId: "missing",
    });
    expect(checkCard({ words: "  \n ", placeId: "p" }).fields).toEqual({ words: "missing" });
    expect(checkCard({ words: "Call", placeId: undefined }).fields).toEqual({
      placeId: "missing",
    });
    expect(checkCard({ words: "Call", placeId: "p" })).toEqual({ fields: {}, remove: 0 });
  });

  test.each([
    [1, 0],
    [wordsLimit, 0],
    [wordsLimit + 1, 1],
  ])("%i characters is %i over", (size, over) => {
    const words = "a".repeat(size);
    const check = checkCard({ words, placeId: "p" });
    expect(check.remove).toBe(over);
    expect(check.fields.words).toBe(over === 0 ? undefined : "too_long");
  });

  test("an emoji counts as one character and is never cut", () => {
    const words = "😀".repeat(501);
    expect(checkCard({ words, placeId: "p" }).remove).toBe(1);
    expect(checkCard({ words: "😀".repeat(500), placeId: "p" }).fields.words).toBeUndefined();
  });
});

describe("keepOriginal", () => {
  test("an unchanged first step keeps the note as it was", () => {
    expect(keepOriginal({ original: "Call", words: "  Call ", note: "a note" })).toEqual({
      ok: true,
      note: "a note",
    });
  });

  test("a change puts the original words first, then a blank line, then the old note", () => {
    expect(
      keepOriginal({ original: "Call the plumber", words: "Call the gas fitter", note: "" }),
    ).toEqual({ ok: true, note: "Call the plumber" });
    expect(
      keepOriginal({
        original: "Call the plumber",
        words: "Call the gas fitter",
        note: "about the leak",
      }),
    ).toEqual({ ok: true, note: "Call the plumber\n\nabout the leak" });
  });

  test("past 10,000 characters it says how much to remove", () => {
    const original = "original";
    const note = "n".repeat(10_000);
    expect(keepOriginal({ original, words: "changed", note })).toEqual({
      ok: false,
      code: "too_long",
      remove: countCharacters(`${original}\n\n${note}`) - 10_000,
    });
    const fits = "n".repeat(10_000 - countCharacters(original) - 2);
    expect(keepOriginal({ original, words: "changed", note: fits }).ok).toBe(true);
  });

  test("property: a kept note starts with the original and ends with the old note", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 400 }).filter((text) => oneLine(text) !== ""),
        fc.string({ maxLength: 9_000 }),
        (original, note) => {
          const words = `${original}x`;
          const kept = keepOriginal({ original, words, note });
          expect(kept.ok).toBe(true);
          if (!kept.ok) return;
          expect(kept.note.startsWith(oneLine(original))).toBe(true);
          expect(kept.note.endsWith(note)).toBe(true);
          expect(countCharacters(kept.note)).toBeLessThanOrEqual(10_000);
        },
      ),
      { numRuns: 200 },
    );
  });

  test("property: a note that doesn't fit is refused and says how much to remove", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 500 }), (original) => {
        const note = "n".repeat(10_000);
        const kept = keepOriginal({ original, words: `${original}x`, note });
        expect(kept.ok).toBe(false);
        if (kept.ok) return;
        expect(kept.remove).toBe(countCharacters(`${oneLine(original)}\n\n${note}`) - 10_000);
      }),
      { numRuns: 100 },
    );
  });
});
