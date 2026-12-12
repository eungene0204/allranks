// Usage: node scripts/validate.mts   — exits non-zero if any data/rankings/*.json is malformed.
import { readdirSync, readFileSync } from "node:fs";
import { validateColumns } from "./validate-columns.mts";
import { loadCountries } from "./lib/countries.mts";
import { checkRanking } from "./lib/check.mts";
import { CATEGORIES } from "../src/lib/categories.ts";
import { THEMES } from "../src/lib/themes.ts";
import { RANK_PAIRS } from "../src/lib/rank-pair-list.ts";
import { READING_GUIDES } from "../src/lib/reading-guides.ts";
import type { RankingFile } from "./lib/types.mts";

const dir = new URL("../data/rankings/", import.meta.url);
const countries = loadCountries();
const categoryIds = new Set(CATEGORIES.map((c) => c.id));
const STALE_DAYS = 120;

let errors = 0;
let warnings = 0;
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const seenIds = new Set<string>();
const publishedIds = new Set<string>();
const pairInfo = new Map<string, { period: string; values: Map<string, number> | undefined }>();

for (const f of files) {
  const problems: string[] = [];
  const warns: string[] = [];
  const need = (cond: boolean, msg: string) => cond || problems.push(msg);
  let r: RankingFile;
  try {
    r = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
  } catch (e) {
    console.error(`✗ ${f}: invalid JSON (${(e as Error).message})`);
    errors++;
    continue;
  }
  problems.push(...checkRanking(r, { countries, categoryIds }, f.replace(/\.json$/, "")));
  need(!seenIds.has(r.id), "duplicate id");
  seenIds.add(r.id);
  if (r.source?.verified !== false && (!["manual", "agent"].includes(r.source?.kind) || r.source.verified === true)) publishedIds.add(r.id);
  {
    // Country values as the divergence block reads them (ranking-correlations.ts countryValues): one finite value per country, no scope/multi/entity tables.
    const items = Array.isArray(r.items) ? r.items : [];
    const plain = !r.scope && !r.multi && !r.entityType && items.length >= 20 && items.every((x) => x.country && Number.isFinite(x.value)) && new Set(items.map((x) => x.country)).size === items.length;
    pairInfo.set(r.id, { period: `${r.year}/${r.asOf ?? ""}`, values: plain ? new Map(items.map((x) => [x.country!, x.value])) : undefined });
  }

  const ageDays = (Date.now() - Date.parse(r.updatedAt)) / 864e5;
  if (!Number.isFinite(ageDays)) problems.push("updatedAt is not a date");
  else if (r.source?.kind !== "manual" && ageDays > STALE_DAYS) warns.push(`data is ${Math.round(ageDays)} days old — run \`${r.source?.kind === "agent" ? "npm run agent -- refresh" : "npm run data:update"}\``);
  if ((r.source?.kind === "manual" || r.source?.kind === "agent") && r.source.verified === false) warns.push(`${r.source.kind} data not yet verified`);

  if (problems.length) {
    errors += problems.length;
    console.error(`✗ ${f}\n${problems.map((p) => `    - ${p}`).join("\n")}`);
  } else {
    console.log(`✓ ${f.padEnd(30)} ${String(r.items.length).padStart(3)} items · ${r.source.kind}`);
  }
  for (const w of warns) { warnings++; console.warn(`  ⚠ ${f}: ${w}`); }
}
// Theme bundles (src/lib/themes.ts) may only point at published rankings and existing reading guides.
const guideIds = new Set(READING_GUIDES.map((g) => g.id));
const themeIds = new Set<string>();
for (const theme of THEMES) {
  const themeProblems = [
    ...(themeIds.has(theme.id) ? ["duplicate theme id"] : []),
    ...theme.rankingIds.filter((id) => !publishedIds.has(id)).map((id) => `ranking "${id}" is missing or unpublished`),
    ...theme.guideIds.filter((id) => !guideIds.has(id)).map((id) => `reading guide "${id}" does not exist`),
  ];
  themeIds.add(theme.id);
  for (const p of themeProblems) console.error(`✗ Theme ${theme.id}: ${p}`);
  errors += themeProblems.length;
}
// Divergence pairs (src/lib/rank-pair-list.ts) must still render: both published, plain country tables,
// same period unless marked mixedPeriods, and at least 20 shared countries. A data refresh that moves one side
// to a new year would otherwise drop the block silently.
const pairKeys = new Set<string>();
for (const pair of RANK_PAIRS) {
  const key = [pair.a, pair.b].sort().join("~");
  const a = pairInfo.get(pair.a), b = pairInfo.get(pair.b);
  const pairProblems = [
    ...(pairKeys.has(key) ? ["duplicate pair"] : []),
    ...[pair.a, pair.b].filter((id) => !publishedIds.has(id)).map((id) => `ranking "${id}" is missing or unpublished`),
    ...[[pair.a, a], [pair.b, b]].filter(([, x]) => x && !(x as { values?: unknown }).values).map(([id]) => `ranking "${id}" is not a plain country table`),
    ...(a && b && a.period !== b.period && !pair.mixedPeriods ? [`periods differ (${a.period} vs ${b.period}); refresh both or mark mixedPeriods`] : []),
    ...(a?.values && b?.values && [...a.values.keys()].filter((c) => b.values!.has(c)).length < 20 ? ["fewer than 20 shared countries"] : []),
  ];
  pairKeys.add(key);
  for (const p of pairProblems) console.error(`✗ Pair ${pair.a} ~ ${pair.b}: ${p}`);
  errors += pairProblems.length;
}
// Explainer context notes (data/editorial/explainers/<id>.json, src/lib/explainer-notes.ts): reviewed, sourced, for a published ranking.
const explainerDir = new URL("../data/editorial/explainers/", import.meta.url);
for (const f of readdirSync(explainerDir).filter((x) => x.endsWith(".json")).sort()) {
  const n = JSON.parse(readFileSync(new URL(f, explainerDir), "utf8")) as { id?: string; verified?: unknown; checkedAt?: string; sections?: { heading?: string; paragraphs?: unknown; position?: string; replaces?: unknown; sources?: { title?: string; url?: string }[] }[] };
  const noteProblems = [
    ...(n.id !== f.replace(/\.json$/, "") ? ["id does not match the file name"] : []),
    ...(n.id && !publishedIds.has(n.id) ? [`ranking "${n.id}" is missing or unpublished`] : []),
    ...(typeof n.verified !== "boolean" ? ["verified must be true or false"] : []),
    ...(!/^\d{4}-\d{2}-\d{2}$/.test(n.checkedAt ?? "") ? ["checkedAt must be YYYY-MM-DD"] : []),
    ...(!Array.isArray(n.sections) || !n.sections.length ? ["no sections"] : []),
    ...(n.sections ?? []).flatMap((s, i) => [
      ...(!s.heading?.trim() ? [`section ${i + 1}: heading missing`] : []),
      ...(!Array.isArray(s.paragraphs) || !s.paragraphs.length || s.paragraphs.some((p) => typeof p !== "string" || !p.trim()) ? [`section ${i + 1}: paragraphs must be non-empty strings`] : []),
      ...(s.replaces !== undefined && (!Array.isArray(s.replaces) || s.replaces.some((h) => typeof h !== "string")) ? [`section ${i + 1}: replaces must be a list of headings`] : []),
      ...(s.position && !["first", "after-geography", "before-reading", "methodology"].includes(s.position) ? [`section ${i + 1}: unknown position "${s.position}"`] : []),
      ...(!s.sources?.length || s.sources.some((x) => !x.title?.trim() || !/^https:\/\//.test(x.url ?? "")) ? [`section ${i + 1}: every section needs sources with a title and an https URL`] : []),
    ]),
  ];
  for (const p of noteProblems) console.error(`✗ Explainer ${f}: ${p}`);
  errors += noteProblems.length;
}
const columnErrors = validateColumns();
for (const error of columnErrors) console.error(`✗ Columns: ${error}`);
errors += columnErrors.length;
console.log(`\n${files.length} ranking files + columns, ${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
