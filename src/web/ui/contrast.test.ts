/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { placeColours } from "../../shared/places.ts";

const tokensCss = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

// AC-011.4, AC-011.12 and N-002: ink on every place colour, and text on each background, is at
// least 4.5 to 1. The values come from tokens.css itself, so a changed token is checked, not a copy.

type Rgb = [number, number, number];

/** Every `--name: value` inside the first block whose selector is exactly `selector`. */
function tokensIn(selector: string): Map<string, string> {
  const start = tokensCss.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`tokens.css has no ${selector} block`);
  const end = tokensCss.indexOf("\n}", start);
  const map = new Map<string, string>();
  for (const match of tokensCss.slice(start, end).matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
    map.set(match[1] as string, (match[2] as string).replace(/\s+/g, " ").trim());
  }
  return map;
}

function hexToRgb(hex: string): Rgb {
  const full = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join("") : hex.slice(1);
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

/** Splits at top-level commas, so color-mix(in srgb, A 20%, var(--x)) comes out as three parts. */
function splitArguments(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  parts.push(current.trim());
  return parts;
}

/** A colour as the browser works it out: a hex, var(--name), or color-mix in sRGB. */
function resolve(value: string, scope: Map<string, string>): Rgb {
  const text = value.trim();
  if (text.startsWith("#")) return hexToRgb(text);
  const variable = /^var\((--[a-z0-9-]+)\)$/.exec(text);
  if (variable) {
    const next = scope.get(variable[1] as string);
    if (next === undefined) throw new Error(`${text} is not defined in tokens.css`);
    return resolve(next, scope);
  }
  const mix = /^color-mix\((.*)\)$/.exec(text);
  if (mix) {
    const [space, first, second] = splitArguments(mix[1] as string);
    if (space !== "in srgb" || first === undefined || second === undefined) {
      throw new Error(`only color-mix(in srgb, A p%, B) is checked, not ${text}`);
    }
    const share = /^(.*) (\d+(?:\.\d+)?)%$/.exec(first);
    if (!share) throw new Error(`color-mix needs a percentage on its first colour: ${text}`);
    const weight = Number(share[2]) / 100;
    const a = resolve(share[1] as string, scope);
    const b = resolve(second, scope);
    return a.map((channel, i) => channel * weight + (b[i] as number) * (1 - weight)) as Rgb;
  }
  throw new Error(`can't work out the colour ${text}`);
}

function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const light = tokensIn(":root");
/** AC-011.11: dark is the same names with other values, so it is the light map with dark over it. */
const darkChosen = tokensIn(':root[data-theme="dark"]');
const dark = new Map([...light, ...darkChosen]);
const colour = (name: string) => resolve(`var(${name})`, light);
const ratio = (text: string, background: string) => contrast(colour(text), colour(background));

describe("the light palette", () => {
  // specs/product/screens.md, token table. A change here is a change to the owner's picture.
  it("holds the colours the spec names", () => {
    const spec: Record<string, string> = {
      "--palette-ink": "#1b2938",
      "--palette-paper": "#ffffff",
      "--palette-wash": "#f4f5f7",
      "--palette-line": "#e4e6ea",
      "--blue": "#9abbe0",
      "--green": "#93c6a5",
      "--yellow": "#f6d06f",
      "--coral": "#f08f78",
      "--lilac": "#c2afda",
      "--pink": "#e3a6c4",
      "--aqua": "#a9d3d0",
      "--sand": "#d4c69a",
    };
    for (const [name, hex] of Object.entries(spec)) {
      expect(light.get(name), name).toBe(hex);
    }
  });

  it("has a token for each of the eight place colours", () => {
    for (const name of placeColours) expect(light.has(`--${name}`), name).toBe(true);
  });
});

describe("contrast in light (AC-011.4, N-002)", () => {
  it.each(placeColours)("ink on %s is at least 4.5 to 1", (name) => {
    expect(ratio("--place-text", `--${name}`)).toBeGreaterThanOrEqual(4.5);
  });

  // A tick box, a task's link and a band are focused on top of their place's colour.
  it.each(placeColours)("the focus ring on %s is at least 3 to 1 (WCAG 2.2, 1.4.11)", (name) => {
    expect(ratio("--focus", `--${name}`)).toBeGreaterThanOrEqual(3);
  });

  it.each(["--bg", "--surface", "--raised"])(
    "text and quiet text on %s are at least 4.5 to 1",
    (background) => {
      expect(ratio("--text", background)).toBeGreaterThanOrEqual(4.5);
      expect(ratio("--text-quiet", background)).toBeGreaterThanOrEqual(4.5);
      expect(ratio("--error", background)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("the due date tag: its words on its fill are at least 4.5 to 1", () => {
    expect(ratio("--tag-text", "--tag-fill")).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["needs attention", "--attention-text", "--attention"],
    ["complete", "--place-text", "--complete"],
  ])("words on what %s are at least 4.5 to 1", (_, text, background) => {
    expect(ratio(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it("main buttons: white on ink is at least 4.5 to 1", () => {
    expect(ratio("--on-ink", "--ink")).toBeGreaterThanOrEqual(4.5);
  });

  it("the focus ring is at least 3 to 1 against every background (WCAG 2.2, 1.4.11)", () => {
    for (const background of ["--bg", "--surface", "--raised"]) {
      expect(ratio("--focus", background)).toBeGreaterThanOrEqual(3);
    }
  });

  it("works a colour mix out the way the browser does", () => {
    const mixed = resolve("color-mix(in srgb, #000000 25%, #ffffff)", light);
    expect(mixed.map(Math.round)).toEqual([191, 191, 191]);
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
  });
});

describe("contrast in dark (AC-011.11)", () => {
  const of = (name: string) => resolve(`var(${name})`, dark);
  const inDark = (text: string, background: string) => contrast(of(text), of(background));
  /** A place's surface, as the stylesheets mix it: so much of its colour over the base. */
  const washed = (place: string, kind: "card" | "tile"): Rgb => {
    const scope = new Map([...dark, ["--place-fill", `var(--${place})`]]);
    const share = scope.get(`--${kind}-wash`);
    return resolve(`color-mix(in srgb, var(--place-fill) ${share}, var(--${kind}-base))`, scope);
  };

  it("is the same whether it was chosen or matched from the device", () => {
    const start = tokensCss.indexOf("@media (prefers-color-scheme: dark)");
    const block = tokensCss.slice(start);
    const matched = new Map<string, string>();
    for (const match of block
      .slice(0, block.indexOf("\n  }"))
      .matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
      matched.set(match[1] as string, (match[2] as string).replace(/\s+/g, " ").trim());
    }
    expect(Object.fromEntries(matched)).toEqual(Object.fromEntries(darkChosen));
  });

  it("holds the colours the spec names", () => {
    expect(of("--bg")).toEqual(hexToRgb("#121417"));
    expect(of("--text")).toEqual(hexToRgb("#e8eaed"));
    expect(of("--surface")).toEqual(hexToRgb("#1a1d21"));
  });

  it.each(["--bg", "--surface", "--raised"])(
    "text, quiet text and error words on %s are at least 4.5 to 1",
    (background) => {
      expect(inDark("--text", background)).toBeGreaterThanOrEqual(4.5);
      expect(inDark("--text-quiet", background)).toBeGreaterThanOrEqual(4.5);
      expect(inDark("--error", background)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(placeColours)(
    "a task's words and small words on a %s card are at least 4.5 to 1",
    (place) => {
      expect(contrast(of("--card-text"), washed(place, "card"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(of("--card-small"), washed(place, "card"))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(placeColours)("the name %s takes on its own card is at least 4.5 to 1", (place) => {
    expect(dark.get("--card-mark-wash")).toBe("100%");
    expect(contrast(of(`--${place}`), washed(place, "card"))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(placeColours)("the count in a full %s pill is at least 4.5 to 1", (place) => {
    expect(inDark("--card-pill-text", `--${place}`)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(placeColours)("a %s tile: its name washed, and in ink when chosen", (place) => {
    expect(contrast(of("--tile-text"), washed(place, "tile"))).toBeGreaterThanOrEqual(4.5);
    expect(inDark("--place-text", `--${place}`)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(placeColours)("the focus ring on a %s card is at least 3 to 1", (place) => {
    expect(contrast(of("--focus"), washed(place, "card"))).toBeGreaterThanOrEqual(3);
  });

  it.each(placeColours)("the tick inside a ticked %s box is at least 3 to 1", (place) => {
    expect(inDark("--card-tick-mark", `--${place}`)).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ["a due date tag", "--tag-text", "--tag-fill"],
    ["needs attention", "--attention-text", "--attention"],
    ["complete", "--place-text", "--complete"],
    ["current", "--place-text", "--yellow"],
    ["a stuck project that is current", "--error-on-place", "--yellow"],
    ["a main button", "--on-ink", "--ink"],
  ])("words on %s are at least 4.5 to 1", (_, text, background) => {
    expect(inDark(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it("the focus ring is at least 3 to 1 against every background", () => {
    for (const background of ["--bg", "--surface", "--raised"]) {
      expect(inDark("--focus", background)).toBeGreaterThanOrEqual(3);
    }
  });
});
