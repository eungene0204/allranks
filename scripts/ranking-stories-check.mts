// Checks the ranking pages' scroll stories (src/lib/scroll-story.ts, src/lib/ranking-stories.ts, FR-180): every rank, value and
// "k of n" bar is recomputed from the raw rows with code independent of the engine, every "#k" a step prints belongs to a dot
// it lights, hand-picked stories still hold, and no sentence claims a cause or a judgement.
// Run: npm run stories:check (also part of prebuild). `-- --print <id>…` prints stories (`all` for every hand-picked one).
import { readFileSync, readdirSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { formatValue } from "../src/lib/format.ts";
import { narrativeEdges } from "../src/lib/narrative-graph.ts";
import { NOUNS, RANKING_STORIES } from "../src/lib/ranking-stories.ts";
import { PER_PERSON_STORIES, perPersonStory } from "../src/lib/per-person-story.ts";
import { DERIVED, MIN_PEOPLE } from "../src/lib/question-graph.ts";
import { rankingScrollStory } from "../src/lib/scroll-story.ts";

const read = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const isPublic = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);
const rankings = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => read<Ranking>(`data/rankings/${f}`)).filter(isPublic);
const byId = new Map(rankings.map((r) => [r.id, r]));
const names = new Map(read<{ code: string; name: string }[]>("data/countries.json").map((c) => [c.code, c.name]));
const CAUSAL = /\bbecause\b|\bcaus(?:e|es|ed)\b|\bdue to\b|\bdrives?\b|\bleads to\b|\bthanks to\b/i;
const JUDGEMENT = /\b(?:best|worst|better|worse)\b/i;
const failures: string[] = [];

/** Entries strictly ahead, plus one; "ahead" follows the list's own order. */
const ahead = (r: Ranking, a: number, b: number) => (r.order === "asc" ? a < b : a > b);
const place = (r: Ranking, code: string) => {
  const item = r.items.find((i) => i.country === code);
  return item && { rank: 1 + r.items.filter((i) => ahead(r, i.value, item.value)).length, value: formatValue(r, item.value) };
};
function bar(a: Ranking, b: Ranking) {
  const shared = a.items.filter((i) => i.country && b.items.some((j) => j.country === i.country)).map((i) => i.country!);
  const upper = (r: Ranking) => {
    const v = new Map(r.items.map((i) => [i.country, i.value]));
    // Above the middle: at most half of the countries are level with it or ahead. A tie across the middle counts for neither half.
    return new Set(shared.filter((c) => shared.filter((o) => !ahead(r, v.get(c)!, v.get(o)!)).length <= shared.length / 2));
  };
  const ua = upper(a), ub = upper(b);
  return { k: [...ua].filter((c) => ub.has(c)).length, n: ua.size };
}

for (const [id, s] of Object.entries(RANKING_STORIES)) {
  for (const x of [id, s.also?.to, s.twist?.to, s.other?.to]) if (x && (!byId.has(x) || !NOUNS[x])) failures.push(`story ${id}: ${x} is not published or has no noun`);
  for (const t of [s.also, s.twist, s.other]) if (t && !t.ask.endsWith("?")) failures.push(`story ${id}: "${t.ask}" is not a question`);
  for (const t of [s.twist, s.other]) if (t && (!t.why.endsWith(".") || CAUSAL.test(t.why) || JUDGEMENT.test(t.why))) failures.push(`story ${id}: "${t.why}" ends without a period, or is causal or a judgement`);
}

const want = process.argv.includes("--print") ? process.argv.slice(process.argv.indexOf("--print") + 1) : [];
let told = 0, picked = 0;
for (const r of rankings) {
  const story = rankingScrollStory(r, narrativeEdges(r, rankings), (c) => names.get(c), rankings);
  const spec = RANKING_STORIES[r.id];
  if (spec) {
    const turns = [spec.also, spec.twist, spec.other].filter(Boolean).length;
    const kept = story ? [spec.also, spec.twist, spec.other].filter((t) => t && story.steps.some((s) => s.ask === t.ask)).length : 0;
    if (kept) picked++;
    if (kept < turns) console.warn(`Story ${r.id}: ${turns - kept} of ${turns} turns no longer hold in the data${kept ? " and are left out" : "; the page falls back"}.`);
  }
  if (!story) continue;
  told++;
  const marks = new Map<string, { rank: number; n: number }>();
  for (const row of story.rows) {
    const table = byId.get(row.id)!;
    for (const m of Object.values(row.marks)) {
      const p = place(table, m.code);
      if (p?.rank !== m.rank || p.value !== m.value) failures.push(`story ${r.id}: ${m.code} on ${row.id} says #${m.rank} ${m.value}, raw #${p?.rank} ${p?.value}`);
      marks.set(`${row.key}-${m.code}`, { rank: m.rank, n: row.n });
    }
  }
  for (const s of story.steps) {
    const lit = s.focus.flatMap((f) => marks.get(f) ?? []);
    for (const [, k, n] of s.text.matchAll(/#(\d+)(?: of (\d+))?/g)) if (!lit.some((m) => m.rank === Number(k) && (!n || m.n === Number(n)))) failures.push(`story ${r.id}: "#${k}${n ? ` of ${n}` : ""}" is not a lit dot in "${s.text}"`);
    if (CAUSAL.test(s.text) || (spec && JUDGEMENT.test(s.text))) failures.push(`story ${r.id}: causal or value wording in "${s.text}"`);
    for (const b of s.bars ?? []) { const x = bar(r, byId.get(b.id)!); if (x.k !== b.k || x.n !== b.n) failures.push(`story ${r.id}: bar ${b.id} ${b.k} of ${b.n}, recount ${x.k} of ${x.n}`); }
  }
  story.tables?.rows.forEach((row) => row.cells.forEach((cell, i) => {
    const p = place(byId.get(story.tables!.cols[i].id)!, row.code);
    if (cell ? p?.rank !== cell.rank || p.value !== cell.value : p) failures.push(`story ${r.id}: reader row ${row.code} on ${story.tables!.cols[i].id}`);
  }));
  if (want.includes(r.id) || (want.includes("all") && spec) || (want.includes("auto") && !spec)) {
    console.log(`\n== ${r.id}: ${story.title}`);
    for (const s of story.steps) console.log(`  - ${s.text}${s.bars ? ` [${s.bars.map((b) => `${b.label} ${b.k}/${b.n}`).join("; ")}]` : ""}${s.ask ? `\n      ? ${s.ask}` : ""}`);
  }
}

// Per-person stories (FR-183): both columns recounted inside the common sample, and every country that would outrank the
// winner but for the population floor is named in the story.
const population = byId.get("population")!;
for (const id of Object.keys(PER_PERSON_STORIES)) {
  const r = byId.get(id);
  const d = DERIVED.find((x) => x.id === PER_PERSON_STORIES[id].derived);
  if (!r || !d || d.a !== id || d.b !== "population") { failures.push(`per person ${id}: not published, or not divided by population`); continue; }
  const s = perPersonStory(r, population, (c) => names.get(c));
  if (!s) { console.warn(`Per-person story ${id}: the order no longer turns over; the page falls back to its scroll story.`); continue; }
  const people = (c: string) => population.items.find((i) => i.country === c)?.value;
  const both = r.items.filter((i) => (people(i.country!) ?? 0) >= MIN_PEOPLE).map((i) => ({ code: i.country!, total: i.value, per: i.value / people(i.country!)! }));
  if (both.length !== s.rows.length) failures.push(`per person ${id}: ${s.rows.length} rows, recount ${both.length}`);
  for (const x of both) {
    const row = s.rows.find((y) => y.code === x.code);
    const total = 1 + both.filter((y) => y.total > x.total).length, per = 1 + both.filter((y) => y.per > x.per).length;
    if (row?.total !== total || row.per !== per) failures.push(`per person ${id}: ${x.code} #${row?.total} → #${row?.per}, recount #${total} → #${per}`);
    if (row && Math.abs(Number(row.perValue.replace(/[^\d.]/g, "")) - x.per * d.scale) > 0.5 * 10 ** -d.decimals + 1e-6) failures.push(`per person ${id}: ${x.code} prints ${row.perValue}`);
  }
  if (s.leader.total !== 1 || s.winner.per !== 1) failures.push(`per person ${id}: ${s.leader.code} and ${s.winner.code} are not the two leaders`);
  const top = Math.max(...both.map((x) => x.per));
  for (const i of r.items) { const p = people(i.country!); if (p && p < MIN_PEOPLE && i.value / p > top && !s.steps.floor.includes(names.get(i.country!)!)) failures.push(`per person ${id}: ${i.country} would lead but is not named`); }
  const text = [s.title, ...Object.values(s.steps), s.takeaway, s.sample, s.note];
  for (const t of text) if (CAUSAL.test(t) || JUDGEMENT.test(t) || /undefined|NaN/.test(t)) failures.push(`per person ${id}: wording in "${t}"`);
  if (want.includes(id)) console.log(`\n== ${id} (per person)\n${text.map((t) => `  - ${t}`).join("\n")}`);
}
console.log(`Ranking stories: ${told} pages (${picked} of ${Object.keys(RANKING_STORIES).length} hand-picked); ${failures.length} errors.`);
if (failures.length) { console.error(failures.slice(0, 50).join("\n")); process.exitCode = 1; }
