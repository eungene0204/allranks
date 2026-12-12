// Checks the question graph (src/lib/question-topics.ts, src/lib/question-graph.ts, FR-177): every topic and link resolves, every
// answer's rank and value is recomputed from the raw rows with code independent of the engine, and trails never run dry.
// Run: npm run questions:check (also part of prebuild). `-- --walk big-mac` prints one trail.
import { readFileSync, readdirSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { isCountryList } from "../src/lib/entity.ts";
import { formatValue } from "../src/lib/format.ts";
import { DERIVED, MIN_PEOPLE, questionOptions, questionTrail, type QuestionOption } from "../src/lib/question-graph.ts";
import { pickQuestions, stateKey } from "../src/lib/question-pick.ts";
import { perPersonStory } from "../src/lib/per-person-story.ts";
import { rankingScrollStory, storyAnswers } from "../src/lib/scroll-story.ts";
import { narrativeEdges } from "../src/lib/narrative-graph.ts";
import { TOPICS } from "../src/lib/question-topics.ts";

const read = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const isPublic = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);
const rankings = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => read<Ranking>(`data/rankings/${f}`)).filter(isPublic);
const byId = new Map(rankings.map((r) => [r.id, r]));
const names = new Map(read<{ code: string; name: string }[]>("data/countries.json").map((c) => [c.code, c.name]));
const name = (c: string) => names.get(c);
const failures: string[] = [];
let checked = 0;

// The hand-written half.
for (const [id, t] of Object.entries(TOPICS)) {
  const r = byId.get(id);
  if (!r || r.scope || !isCountryList(r)) failures.push(`topic ${id}: not a published world country ranking`);
  // #1 is the highest value in every question's wording.
  if (r && r.order !== "desc") failures.push(`topic ${id}: lists low values first; its wording assumes #1 = most`);
  if (!t.ask.endsWith("?") || !t.of.endsWith("?") || !t.of.includes("{c}")) failures.push(`topic ${id}: ask/of must be questions and of must name {c}`);
  if (new Set(t.to).size !== t.to.length || t.to.includes(id)) failures.push(`topic ${id}: repeated or self link`);
  for (const to of t.to) if (!TOPICS[to]) failures.push(`topic ${id} → ${to}: no topic`);
}
for (const [id, t] of Object.entries(TOPICS)) {
  const l = t.lead;
  if (!l) continue;
  if (l.kind === "derived" ? !DERIVED.some((d) => d.id === l.id) : !l.ask.endsWith("?")) failures.push(`topic ${id}: lead is not a question or a derived table`);
  if ((l.kind === "leader" || l.kind === "within") && !byId.has(l.to)) failures.push(`topic ${id}: lead to ${l.to}, not published`);
}
for (const d of DERIVED) for (const id of [d.a, d.b, ...d.to]) if (!byId.has(id)) failures.push(`derived ${d.id}: ${id} not published`);
const reached = new Set(["big-mac"]);
for (const id of reached) for (const to of TOPICS[id]?.to ?? []) reached.add(to);
for (const id of Object.keys(TOPICS)) if (!reached.has(id)) failures.push(`topic ${id}: no path from big-mac`);

/** The trail as the ranking page builds it: without what its scroll story already told. */
const shownIn = (r: Ranking) => perPersonStory(r, byId.get("population"), name)?.answers ?? storyAnswers(rankingScrollStory(r, narrativeEdges(r, rankings), name, rankings));
const pageTrail = (r: Ranking) => questionTrail(r, rankings, name, shownIn(r));

/** Raw rank: 1 + the rows that beat it. */
const rawRank = (r: Ranking, v: number) => 1 + r.items.filter((i) => i.country && (r.order === "asc" ? i.value < v : i.value > v)).length;
function checkOption(where: string, q: QuestionOption) {
  checked++;
  if (!q.question.endsWith("?") || /\{|undefined|NaN/.test(q.question + q.answer)) failures.push(`${where}: malformed "${q.question}" / "${q.answer}"`);
  if (/\bbecause\b|\bcaus(?:e|es|ed)\b(?!.*association)|\bdue to\b|\bthanks to\b/i.test(q.answer)) failures.push(`${where}: causal wording`);
  const d = DERIVED.find((x) => x.id === q.next.table);
  for (const m of q.marks) {
    if (!q.answer.includes(`#${m.rank} `) && m.rank !== 1) failures.push(`${where}: rank #${m.rank} not in the answer`);
    if (!q.answer.includes(m.value)) failures.push(`${where}: value ${m.value} not in the answer`);
    if (d) {
      const get = (id: string, c: string) => byId.get(id)!.items.find((i) => i.country === c)?.value;
      const at = (c: string) => { const a = get(d.a, c), b = get(d.b, c); return a && b && a > 0 && b > 0 && (d.b !== "population" || b >= MIN_PEOPLE) ? (d.invert ? b / a : a / b) * d.scale : undefined; };
      const all = byId.get(d.a)!.items.flatMap((i) => at(i.country!) ?? []);
      const v = at(m.code)!;
      if (all.length !== q.n || 1 + all.filter((x) => x > v).length !== m.rank) failures.push(`${where}: derived rank of ${m.code} not recomputed`);
      if (Math.abs(Number(m.value.replace(/[^\d.]/g, "")) - v) > 0.5 * 10 ** -d.decimals + 1e-6) failures.push(`${where}: derived value ${m.value} vs ${v}`);
    } else if (q.kind === "lead" && q.sources.length > 1) {
      // "within": places recounted among this list's entries over the threshold that the other list also has.
      const own = byId.get(q.sources[0].id)!, other = byId.get(q.sources[1].id)!, l = TOPICS[own.id].lead;
      const min = l?.kind === "within" ? l.min : Infinity;
      const group = other.items.filter((i) => (own.items.find((x) => x.country === i.country)?.value ?? -Infinity) >= min);
      const v = group.find((i) => i.country === m.code)?.value;
      if (v === undefined || group.length !== q.n || 1 + group.filter((i) => i.value > v).length !== m.rank || formatValue(other, v) !== m.value) failures.push(`${where}: ${m.code} not recomputed within the group`);
    } else {
      const r = byId.get(q.next.table)!, v = r.items.find((i) => i.country === m.code)!.value;
      if (rawRank(r, v) !== m.rank || formatValue(r, v) !== m.value) failures.push(`${where}: ${m.code} is #${rawRank(r, v)} ${formatValue(r, v)}, shown #${m.rank} ${m.value}`);
    }
  }
}

// Every topic page opens a trail of three questions, and any path through it keeps offering some for eight steps.
const DEPTH = 8;
for (const id of Object.keys(TOPICS)) {
  const root = pageTrail(byId.get(id)!);
  if (!root) { console.log(`  note: ${id} has a shared #1 or too few questions; the page keeps its plain next-question cards`); continue; }
  for (const q of root.options) if (q.question === TOPICS[id].ask) failures.push(`trail ${id}: asks the page's own question again`);
  if (!root.known.includes(root.mark.value) || /\?/.test(root.known)) failures.push(`trail ${id}: "${root.known}" is not what the page has shown`);
  // A hand-written lead comes first, unless the page has already answered it or the data no longer support it.
  if (TOPICS[id].lead && !["lead", "derived"].includes(pickQuestions(root.options, [], root.told)[0]?.kind)) console.warn(`  note: ${id}: its lead question is not offered`);
  for (let path = 0; path < 3; path++) {
    const trail: QuestionOption[] = [];
    let options = root.options;
    for (let step = 0; step < DEPTH; step++) {
      const offered = pickQuestions(options, trail, root.told);
      if (!offered.length || (step === 0 && offered.length < 3)) { failures.push(`trail ${id}/${path}: ${offered.length} questions at step ${step}`); break; }
      if (new Set(offered.map((q) => q.question)).size !== offered.length) failures.push(`trail ${id}/${path}: repeated question`);
      for (const q of offered) if (root.told.includes(stateKey(q.next))) failures.push(`trail ${id}/${path} step ${step}: asks what the page already told (${q.key})`);
      for (const q of offered) checkOption(`trail ${id}/${path} step ${step} (${q.key})`, q);
      const q = offered[(path + step) % offered.length];
      trail.push(q);
      options = questionOptions(q.next.table, q.next.country, rankings, name);
    }
  }
}
// A spread of rankings without a topic: the computed edges must read and recompute the same way.
const rest = rankings.filter((r) => !r.scope && isCountryList(r) && !TOPICS[r.id]);
let opened = 0;
for (let i = 0; i < rest.length; i += 12) {
  const root = pageTrail(rest[i]);
  if (!root) continue;
  opened++;
  for (const q of pickQuestions(root.options, [], root.told)) checkOption(`trail ${rest[i].id} (${q.key})`, q);
}

const walk = process.argv.indexOf("--walk");
if (walk > 0) {
  const root = pageTrail(byId.get(process.argv[walk + 1])!);
  if (root) {
    console.log(`${root.known}`);
    const trail: QuestionOption[] = [];
    let options = root.options;
    for (let step = 0; step < 6; step++) {
      const offered = pickQuestions(options, trail, root.told);
      offered.forEach((q, i) => console.log(`${"  ".repeat(step + 1)}${i === step % offered.length ? "▶" : "·"} [${q.tag}] ${q.question}\n${"  ".repeat(step + 1)}    ${q.answer}${q.note ? ` (${q.note})` : ""}`));
      const q = offered[step % offered.length];
      if (!q) break;
      trail.push(q);
      options = questionOptions(q.next.table, q.next.country, rankings, name);
    }
  }
}
console.log(`Question graph: ${Object.keys(TOPICS).length} topics, ${Object.values(TOPICS).reduce((n, t) => n + t.to.length, 0)} links, ${DERIVED.length} derived questions; ${checked} answers recomputed, ${opened} computed trails sampled.`);
if (failures.length) { console.error(`✗ ${failures.length} problems\n` + [...new Set(failures)].slice(0, 40).join("\n")); process.exit(1); }
