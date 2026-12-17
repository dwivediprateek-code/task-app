import { describe, expect, it } from "vitest";
import { checkLook, declarationsOf, problemsInSheet, readAllowlist } from "./check-look.ts";

const sheet = (css: string, path = "src/web/ui/example.css") => ({ path, css });

describe("the look check (AC-011.12)", () => {
  it("fails a file with a hex colour", () => {
    const problems = checkLook([sheet(".a { color: #fff; }")], []);
    expect(problems).toHaveLength(1);
    expect(problems[0]?.message).toContain("raw colour");
  });

  it("passes a file that uses a token", () => {
    expect(
      checkLook([sheet(".a { color: var(--text); background: var(--surface); }")], []),
    ).toEqual([]);
  });

  it("fails rgb, hsl and named colours, but not transparent, currentColor or a token that holds a colour name", () => {
    for (const bad of [
      "color: rgb(0 0 0)",
      "background: hsl(10 20% 30%)",
      "border: 1px solid red",
      "color: WHITE",
    ]) {
      expect(problemsInSheet(sheet(`.a { ${bad}; }`)), bad).toHaveLength(1);
    }
    for (const fine of [
      "color: transparent",
      "color: currentColor",
      "color: inherit",
      "background: var(--blue)",
      "border: 2px solid var(--coral)",
      "background: color-mix(in srgb, var(--place-fill) 20%, var(--bg))",
    ]) {
      expect(problemsInSheet(sheet(`.a { ${fine}; }`)), fine).toEqual([]);
    }
  });

  it("fails a colour hidden in a local custom property or in a var() fallback", () => {
    expect(problemsInSheet(sheet(".a { --mine: #fff; color: var(--mine); }"))).toHaveLength(1);
    expect(problemsInSheet(sheet(".a { color: var(--pill, #fff); }"))).toHaveLength(1);
    expect(problemsInSheet(sheet(".a { color: var(--pill, white); }"))).toHaveLength(1);
    expect(problemsInSheet(sheet(".a { --pill: var(--ink); color: var(--pill); }"))).toEqual([]);
  });

  it("fails a corner or font size that comes from a token of another kind, or has a fallback", () => {
    for (const bad of [
      "border-radius: var(--mine)",
      "border-radius: var(--radius-card, 6px)",
      "font-size: var(--space-3)",
      "font-size: var(--text-m, 14px)",
    ]) {
      expect(problemsInSheet(sheet(`.a { ${bad}; }`)), bad).toHaveLength(1);
    }
  });

  it("looks at values only, not selectors", () => {
    expect(
      problemsInSheet(sheet('.place-button[data-colour="blue"]:hover { color: var(--text); }')),
    ).toEqual([]);
  });

  it("fails a corner or font size that isn't a token, and allows 0, 50% and inherit", () => {
    expect(problemsInSheet(sheet(".a { border-radius: 6px; }"))).toHaveLength(1);
    expect(problemsInSheet(sheet(".a { border-top-left-radius: 0.5rem; }"))).toHaveLength(1);
    expect(problemsInSheet(sheet(".a { font-size: 0.9rem; }"))).toHaveLength(1);
    expect(problemsInSheet(sheet(".a { font: 700 1rem / 1.4 sans-serif; }"))).toHaveLength(1);
    for (const fine of [
      "border-radius: var(--radius-card)",
      "border-radius: 50%",
      "border-radius: 0",
      "border-radius: var(--radius-card) var(--radius-card) 0 0",
      "font-size: var(--text-m)",
      "font-size: inherit",
      "font: inherit",
      "font: 700 var(--text-m) / 1.4 var(--font)",
    ]) {
      expect(problemsInSheet(sheet(`.a { ${fine}; }`)), fine).toEqual([]);
    }
  });

  it("ignores comments and reads declarations inside media queries", () => {
    const css = "/* #fff and 6px */ @media (min-width: 720px) { .a { color: #000; } }";
    expect(declarationsOf(css)).toEqual([{ property: "color", value: "#000" }]);
  });

  it("skips tokens.css", () => {
    expect(checkLook([sheet(":root { --x: #fff; }", "src/web/ui/tokens.css")], [])).toEqual([]);
  });

  it("skips an allowlisted file, but fails once that file is clean or gone", () => {
    const dirty = sheet(".a { color: #fff; }", "src/web/old.css");
    const clean = sheet(".a { color: var(--text); }", "src/web/new.css");
    expect(checkLook([dirty], ["src/web/old.css"])).toEqual([]);
    expect(checkLook([clean], ["src/web/new.css"])[0]?.message).toContain("Remove it");
    expect(checkLook([clean], ["src/web/gone.css"])[0]?.message).toContain("Remove it");
  });

  it("reads the allowlist without comments and blank lines", () => {
    expect(readAllowlist("# why\n\nsrc/a.css # note\nsrc/b.css\n")).toEqual([
      "src/a.css",
      "src/b.css",
    ]);
  });
});
