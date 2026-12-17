// AC-011.12: only src/web/ui/tokens.css may hold a raw colour, corner size or font size. Every
// other stylesheet uses the token names, so the look can't drift away from the picture again.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export type Sheet = { path: string; css: string };
export type Problem = { path: string; message: string };

const TOKENS = "src/web/ui/tokens.css";

const namedColours = [
  "aliceblue",
  "antiquewhite",
  "aqua",
  "aquamarine",
  "azure",
  "beige",
  "bisque",
  "black",
  "blanchedalmond",
  "blue",
  "blueviolet",
  "brown",
  "burlywood",
  "cadetblue",
  "chartreuse",
  "chocolate",
  "coral",
  "cornflowerblue",
  "cornsilk",
  "crimson",
  "cyan",
  "darkblue",
  "darkcyan",
  "darkgoldenrod",
  "darkgray",
  "darkgreen",
  "darkgrey",
  "darkkhaki",
  "darkmagenta",
  "darkolivegreen",
  "darkorange",
  "darkorchid",
  "darkred",
  "darksalmon",
  "darkseagreen",
  "darkslateblue",
  "darkslategray",
  "darkslategrey",
  "darkturquoise",
  "darkviolet",
  "deeppink",
  "deepskyblue",
  "dimgray",
  "dimgrey",
  "dodgerblue",
  "firebrick",
  "floralwhite",
  "forestgreen",
  "fuchsia",
  "gainsboro",
  "ghostwhite",
  "gold",
  "goldenrod",
  "gray",
  "green",
  "greenyellow",
  "grey",
  "honeydew",
  "hotpink",
  "indianred",
  "indigo",
  "ivory",
  "khaki",
  "lavender",
  "lavenderblush",
  "lawngreen",
  "lemonchiffon",
  "lightblue",
  "lightcoral",
  "lightcyan",
  "lightgoldenrodyellow",
  "lightgray",
  "lightgreen",
  "lightgrey",
  "lightpink",
  "lightsalmon",
  "lightseagreen",
  "lightskyblue",
  "lightslategray",
  "lightslategrey",
  "lightsteelblue",
  "lightyellow",
  "lime",
  "limegreen",
  "linen",
  "magenta",
  "maroon",
  "mediumaquamarine",
  "mediumblue",
  "mediumorchid",
  "mediumpurple",
  "mediumseagreen",
  "mediumslateblue",
  "mediumspringgreen",
  "mediumturquoise",
  "mediumvioletred",
  "midnightblue",
  "mintcream",
  "mistyrose",
  "moccasin",
  "navajowhite",
  "navy",
  "oldlace",
  "olive",
  "olivedrab",
  "orange",
  "orangered",
  "orchid",
  "palegoldenrod",
  "palegreen",
  "paleturquoise",
  "palevioletred",
  "papayawhip",
  "peachpuff",
  "peru",
  "pink",
  "plum",
  "powderblue",
  "purple",
  "rebeccapurple",
  "red",
  "rosybrown",
  "royalblue",
  "saddlebrown",
  "salmon",
  "sandybrown",
  "seagreen",
  "seashell",
  "sienna",
  "silver",
  "skyblue",
  "slateblue",
  "slategray",
  "slategrey",
  "snow",
  "springgreen",
  "steelblue",
  "tan",
  "teal",
  "thistle",
  "tomato",
  "turquoise",
  "violet",
  "wheat",
  "white",
  "whitesmoke",
  "yellow",
  "yellowgreen",
];

// A name after "-" is part of a token name (var(--blue)), so it isn't a colour.
const namedColour = new RegExp(`(?<![\\w-])(?:${namedColours.join("|")})(?![\\w-])`, "i");
const colourFunction = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const hexColour = /#[0-9a-f]{3,8}(?![\w-])/i;

// Properties whose words are never colours. Custom properties are checked like any other, or a
// stylesheet could keep a raw colour in one of its own.
const notColourProperties =
  /^(?:font|font-family|content|grid|grid-.*|animation|animation-.*|transition|transition-.*|will-change|list-style|list-style-.*|counter-.*|view-transition-name|container|container-name|anchor-name)$/;

type Declaration = { property: string; value: string };

/** Comments and strings out, so words inside them are never read as values. */
function plain(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
}

/** Each `property: value` pair, skipping selectors and at-rule preludes. */
export function declarationsOf(css: string): Declaration[] {
  const text = plain(css);
  const found: Declaration[] = [];
  let depth = 0;
  let chunk = "";
  const finish = (isBlockStart: boolean) => {
    const trimmed = chunk.trim();
    chunk = "";
    if (isBlockStart || trimmed === "") return;
    const colon = trimmed.indexOf(":");
    if (colon < 1) return;
    found.push({
      property: trimmed.slice(0, colon).trim().toLowerCase(),
      value: trimmed.slice(colon + 1).trim(),
    });
  };
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth > 0) {
      chunk += char;
    } else if (char === "{") {
      finish(true);
    } else if (char === "}" || char === ";") {
      finish(false);
    } else {
      chunk += char;
    }
  }
  finish(false);
  return found;
}

/** The value with every var(...) group, however nested, replaced by a plain marker. */
function withoutVars(value: string): string {
  let out = "";
  let i = 0;
  while (i < value.length) {
    if (value.startsWith("var(", i)) {
      let depth = 0;
      let j = i + 3;
      for (; j < value.length; j += 1) {
        if (value[j] === "(") depth += 1;
        if (value[j] === ")") {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      out += "V";
      i = j + 1;
    } else {
      out += value[i];
      i += 1;
    }
  }
  return out;
}

const keywordsOnly = /^(?:V|0|50%|inherit|unset|initial|revert|calc|clamp|min|max|[\s*+/(),-])*$/;

/** True when the value is made only of `--<prefix>-…` tokens, with no fallback, and plain keywords. */
function isTokenSize(value: string, prefix: "radius" | "text"): boolean {
  const token = new RegExp(`var\\(\\s*--${prefix}-[\\w-]+\\s*\\)`, "g");
  return keywordsOnly.test(value.replace(token, "V").trim());
}

const radius = /^(?:border(?:-[a-z]+){0,2}-radius)$/;

export function problemsInSheet({ path, css }: Sheet): Problem[] {
  const problems: Problem[] = [];
  for (const { property, value } of declarationsOf(css)) {
    // The whole value, fallbacks included. A token's own name never matches (var(--blue)).
    if (!notColourProperties.test(property)) {
      const raw =
        hexColour.exec(value)?.[0] ??
        colourFunction.exec(value)?.[0] ??
        namedColour.exec(value)?.[0];
      if (raw) problems.push({ path, message: `${property}: ${value} uses a raw colour (${raw})` });
    }
    if (radius.test(property) && !isTokenSize(value, "radius")) {
      problems.push({ path, message: `${property}: ${value} is not a corner token` });
    }
    if (property === "font-size" && !isTokenSize(value, "text")) {
      problems.push({ path, message: `${property}: ${value} is not a type token` });
    }
    if (property === "font" && /\d(?:px|r?em|pt|ch|vw|vh|%)/.test(withoutVars(value))) {
      problems.push({ path, message: `${property}: ${value} holds a raw font size` });
    }
  }
  return problems;
}

/** Every stylesheet except the tokens file must be clean. */
export function checkLook(sheets: Sheet[]): Problem[] {
  return sheets.filter((sheet) => sheet.path !== TOKENS).flatMap(problemsInSheet);
}

function stylesheets(folder: string, root: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(folder)) {
    const full = join(folder, name);
    if (statSync(full).isDirectory()) out.push(...stylesheets(full, root));
    else if (name.endsWith(".css")) out.push(relative(root, full).split("\\").join("/"));
  }
  return out.sort();
}

function main() {
  const root = join(import.meta.dirname, "..");
  const sheets = stylesheets(join(root, "src/web"), root).map((path) => ({
    path,
    css: readFileSync(join(root, path), "utf8"),
  }));
  const problems = checkLook(sheets);
  for (const problem of problems) console.error(`look: ${problem.path}: ${problem.message}`);
  if (problems.length > 0) {
    console.error(
      "look: use the names in src/web/ui/tokens.css (--text, --radius-control, --text-m ...), not raw values",
    );
    process.exit(1);
  }
  console.log(`look: ok (${sheets.length} stylesheets)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
