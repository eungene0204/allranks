// Usage:  node scripts/design-check.mts [--list] [--write-baseline]
//   Guards the design system (docs/design-system.md). Tokens live only in src/app/tokens.css; every other
//   stylesheet must use var(--…) or a value that is on a token scale. Rules:
//     color     raw hex / rgb() / hsl() / oklch() literal outside tokens.css
//     font-size px size that is not a --fs-* step (clamp() is allowed)
//     radius    border-radius length that is not a --radius* step, 0 or 50%
//     weight    font-weight outside 400/600/700/800
//     z-index   raw z-index above 3 (use --z-*)
//     media     @media width other than the 640px / 900px breakpoints
//     undefined var(--x) that no stylesheet defines (typo guard)
//     brand     BRAND.accent in src/lib/brand.ts differs from --accent
//   Existing debt is frozen in scripts/design-baseline.json: the check fails only when a rule's count grows.
//   After paying debt down, run with --write-baseline so the lower count becomes the new ceiling.
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const args = process.argv.slice(2);
const TOKENS = "src/app/tokens.css";
const BASELINE = "scripts/design-baseline.json";

const walk = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((f) => {
    const rel = join(dir, f);
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });

const files = walk("src");
const css = files.filter((f) => f.endsWith(".css") && f !== TOKENS);
const tsx = files.filter((f) => f.endsWith(".tsx") || f.endsWith(".ts"));
const tokenSrc = readFileSync(join(root, TOKENS), "utf8");

const tokenValues = (prefix: RegExp) =>
  new Set([...tokenSrc.matchAll(/--([\w-]+):\s*([^;]+);/g)].filter((m) => prefix.test(m[1])).map((m) => m[2].trim()));
const fontSizes = tokenValues(/^fs-/);
const radii = new Set([...tokenValues(/^radius/), "0", "50%"]);
const weights = new Set(["400", "600", "700", "800", "normal", "bold", "inherit"]);
const breakpoints = new Set(["640px", "900px"]);

type Hit = { rule: string; file: string; line: number; text: string };
const hits: Hit[] = [];
const defined = new Set<string>();
const used: { name: string; file: string; line: number }[] = [];

for (const m of tokenSrc.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1]);

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));

for (const file of css) {
  const lines = stripComments(readFileSync(join(root, file), "utf8")).split("\n");
  lines.forEach((text, i) => {
    const add = (rule: string) => hits.push({ rule, file, line: i + 1, text: text.trim().slice(0, 140) });
    for (const m of text.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1]);
    for (const m of text.matchAll(/var\((--[\w-]+)/g)) used.push({ name: m[1], file, line: i + 1 });
    for (const _ of text.matchAll(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/g)) add("color");
    for (const m of text.matchAll(/font-size:\s*([\d.]+px)/g)) if (!fontSizes.has(m[1])) add("font-size");
    for (const m of text.matchAll(/border(?:-[a-z]+)*-radius:\s*([^;}]+)/g))
      for (const v of m[1].trim().split(/\s+|\//).filter(Boolean)) if (!v.startsWith("var(") && !radii.has(v)) { add("radius"); break; }
    for (const m of text.matchAll(/font-weight:\s*([\w]+)/g)) if (!weights.has(m[1])) add("weight");
    for (const m of text.matchAll(/z-index:\s*(-?\d+)/g)) if (Number(m[1]) > 3) add("z-index");
    for (const m of text.matchAll(/@media[^{]*?(?:min|max)-width:\s*(\d+px)/g)) if (!breakpoints.has(m[1])) add("media");
  });
}

// Inline styles in components may reference tokens too; collect var() uses so typos are caught there as well.
for (const file of tsx) {
  readFileSync(join(root, file), "utf8").split("\n").forEach((text, i) => {
    for (const m of text.matchAll(/["'`(]\s*(--[\w-]+)\s*["'`:]/g)) defined.add(m[1]); // style={{ "--c": … }}
    for (const m of text.matchAll(/var\((--[\w-]+)/g)) used.push({ name: m[1], file, line: i + 1 });
  });
}
for (const u of used)
  if (!defined.has(u.name)) hits.push({ rule: "undefined", file: u.file, line: u.line, text: `var(${u.name}) is never defined` });

const brand = readFileSync(join(root, "src/lib/brand.ts"), "utf8").match(/accent:\s*"(#[0-9a-fA-F]+)"/)?.[1];
const accent = tokenSrc.match(/--accent:\s*(#[0-9a-fA-F]+)/)?.[1];
if (brand?.toLowerCase() !== accent?.toLowerCase())
  hits.push({ rule: "brand", file: "src/lib/brand.ts", line: 0, text: `BRAND.accent ${brand} ≠ --accent ${accent}` });

const counts: Record<string, number> = {};
for (const h of hits) counts[h.rule] = (counts[h.rule] ?? 0) + 1;
const rules = ["color", "font-size", "radius", "weight", "z-index", "media", "undefined", "brand"];

if (args.includes("--write-baseline")) {
  writeFileSync(join(root, BASELINE), JSON.stringify(Object.fromEntries(rules.map((r) => [r, counts[r] ?? 0])), null, 2) + "\n");
  console.log(`Wrote ${BASELINE}`);
  process.exit(0);
}

let baseline: Record<string, number> = {};
try { baseline = JSON.parse(readFileSync(join(root, BASELINE), "utf8")); } catch { /* no baseline: everything is new */ }

let failed = false;
console.log("Design system check (tokens: src/app/tokens.css, rules: docs/design-system.md)\n");
for (const rule of rules) {
  const n = counts[rule] ?? 0, max = baseline[rule] ?? 0;
  const state = n > max ? "FAIL" : n < max ? "down" : "ok";
  if (n > max) failed = true;
  console.log(`  ${state.padEnd(4)}  ${rule.padEnd(10)} ${String(n).padStart(4)} / baseline ${max}`);
}
const shown = args.includes("--list") ? hits : hits.filter((h) => (counts[h.rule] ?? 0) > (baseline[h.rule] ?? 0));
if (shown.length) {
  console.log("");
  for (const h of shown) console.log(`  [${h.rule}] ${h.file}:${h.line}  ${h.text}`);
}
if (Object.entries(counts).some(([r, n]) => n < (baseline[r] ?? 0)))
  console.log("\nDebt went down — run `npm run design:check -- --write-baseline` to lock in the lower ceiling.");
if (failed) {
  console.log("\nNew raw design values. Use a token from src/app/tokens.css (or add one there, documented in docs/design-system.md).");
  process.exit(1);
}
