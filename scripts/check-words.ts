// D-024: some words may not appear anywhere in the project. The list is stored scrambled on purpose,
// so it gives nothing away. Run with file names to check only those, or with none to check everything.
//   --text <file>      checks a commit message
//   --scramble "words" prints the line to add for another phrase of one to three words
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";

const ruledOut = new Set([
  "091bf0d1225eb09a59e2",
  "17d262c8f69ac6494157",
  "5f1e2c4cd11ba0679060",
  "641607b8edb238df12b6",
  "74694a78d664c9f11b5a",
  "7710b9f9d10e76c26bfa",
  "ae703f5801bf00732cd6",
  "b7041cc3f77e72adda9c",
  "b8209ec499ffc259cbb5",
  "d01a715165592443e6d9",
  "da5d0bfb845b495d5097",
  "ef5806f28d80412835c9",
  "f73d6a294a704b09740e",
  "fd7f083bbfac628be599",
]);

const scramble = (phrase: string) =>
  createHash("sha256").update(`task-app:${phrase}`).digest("hex").slice(0, 20);

/** "nextStepList", "next_step-list" and "Next step: list" all become the same three words. */
const wordsOf = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const seen = new Map<string, boolean>();
function isRuledOut(phrase: string): boolean {
  let answer = seen.get(phrase);
  if (answer === undefined) {
    answer = ruledOut.has(scramble(phrase));
    seen.set(phrase, answer);
  }
  return answer;
}

function hasRuledOutWord(text: string): boolean {
  const words = wordsOf(text);
  return words.some((_, i) =>
    [1, 2, 3].some((length) => isRuledOut(words.slice(i, i + length).join(" "))),
  );
}

function problemsIn(file: string): string[] {
  const inName = hasRuledOutWord(file) ? [`${file}: the file name`] : [];
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return inName;
  const text = readFileSync(file, "utf8");
  if (text.includes("\0")) return inName;
  const lines = text.split("\n");
  return [
    ...inName,
    // Each line is read with the next one, to catch a phrase that wraps.
    ...lines.flatMap((line, i) =>
      hasRuledOutWord(line) ||
      (!hasRuledOutWord(lines[i + 1] ?? "") && hasRuledOutWord(`${line} ${lines[i + 1] ?? ""}`))
        ? [`${file}:${i + 1}`]
        : [],
    ),
  ];
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === "--scramble") {
  console.log(`  "${scramble(wordsOf(rest.join(" ")).join(" "))}",`);
} else {
  const everything = () =>
    execFileSync("git", ["ls-files", "-z", "-co", "--exclude-standard"], { encoding: "utf8" })
      .split("\0")
      .filter((file) => file && file !== "package-lock.json");
  const files = mode === "--text" ? rest : mode ? [mode, ...rest] : everything();
  const problems = files.flatMap(problemsIn);
  if (problems.length) {
    console.error(`words: FAIL: ruled-out words (D-024) in:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`words: ok (${files.length} files)`);
}
