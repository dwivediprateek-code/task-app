#!/usr/bin/env node
// CSS token linter: fails if any stylesheet outside tokens.css uses raw colours,
// corner radii or font sizes instead of var(--...) tokens.
// Usage: node scripts/check-tokens.mjs [--dir src] [--tokens tokens.css]
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
let rootDir = "src";
let tokensFile = "tokens.css";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--dir" && args[i + 1]) rootDir = args[++i];
  else if (args[i] === "--tokens" && args[i + 1]) tokensFile = args[++i];
}

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage"]);
const RAW_COLOR =
  /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\s*\(/i;
const RAW_FONT_SIZE = /^\s*font-size\s*:\s*(?!var\(|inherit\b|initial\b|unset\b|revert\b)/i;
const RAW_RADIUS =
  /^\s*border(?:-(?:top|bottom)-(?:left|right))?-radius\s*:\s*(?!var\(|0\b|inherit\b|initial\b|unset\b|none\b)/i;

function walkCss(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkCss(full, out);
    else if (entry.isFile() && entry.name.endsWith(".css") && entry.name !== tokensFile) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

const violations = [];
for (const file of walkCss(rootDir)) {
  const lines = stripComments(readFileSync(file, "utf8")).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*@media\b|^\s*@container\b|^\s*@supports\b/.test(line)) continue;
    // Allow fallback inside var(--token, ...) only if no raw value outside var(); here flag any raw colour.
    if (RAW_COLOR.test(line)) {
      violations.push(`${relative(process.cwd(), file)}:${i + 1}: raw colour (${line.trim()})`);
    }
    if (RAW_FONT_SIZE.test(line)) {
      violations.push(`${relative(process.cwd(), file)}:${i + 1}: raw font-size (${line.trim()})`);
    }
    if (RAW_RADIUS.test(line)) {
      violations.push(`${relative(process.cwd(), file)}:${i + 1}: raw border-radius (${line.trim()})`);
    }
  }
}

if (violations.length > 0) {
  console.error(`tokens: FAIL (${violations.length} violation${violations.length === 1 ? "" : "s"}):`);
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}
console.log(`tokens: ok (${rootDir})`);
