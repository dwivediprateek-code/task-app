import { describe, expect, test } from "vitest";
import { noteRuns } from "./note-links.ts";

describe("noteRuns", () => {
  test("plain text stays exactly as it was, newlines included", () => {
    expect(noteRuns("first line\nsecond line")).toEqual([
      { kind: "text", text: "first line\nsecond line", at: 0 },
    ]);
    expect(noteRuns("")).toEqual([]);
  });

  test("http and https addresses become links, with sentence punctuation left outside", () => {
    expect(noteRuns("Read https://example.com/a?b=1. Then stop.")).toEqual([
      { kind: "text", text: "Read ", at: 0 },
      { kind: "link", text: "https://example.com/a?b=1", href: "https://example.com/a?b=1", at: 5 },
      { kind: "text", text: ". Then stop.", at: 30 },
    ]);
  });

  test("other schemes and bare names stay plain text", () => {
    for (const text of [
      "javascript:alert(1)",
      "mailto:someone@example.com",
      "example.com is not a link",
      "ftp://example.com/file",
    ]) {
      expect(noteRuns(text)).toEqual([{ kind: "text", text, at: 0 }]);
    }
  });

  test("several links keep their order", () => {
    expect(noteRuns("https://a.test and http://b.test")).toEqual([
      { kind: "link", text: "https://a.test", href: "https://a.test", at: 0 },
      { kind: "text", text: " and ", at: 14 },
      { kind: "link", text: "http://b.test", href: "http://b.test", at: 19 },
    ]);
  });
});
