// Data Validation Engine for the story layer: every headline and Discovery finding is recomputed from the raw rows with code
// independent of src/lib/insight-engine.ts, and the numbers printed in each sentence must match the recomputation.
// Run: npm run insights:check (also part of prebuild).
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { extractInsights, discoveryInsights, type Insight } from "../src/lib/insight-engine.ts";
import { rankingOpening } from "../src/lib/ranking-opening.ts";
import { planStory } from "../src/lib/story-plan.ts";
import { headlineSays, keyTakeawayPoints } from "../src/lib/takeaways.ts";
import { isAdditive } from "../src/lib/viz.ts";
import { formatValue, parseFormatted, ranked } from "../src/lib/format.ts";
import { checkPolish } from "../src/lib/headline-polish.ts";
import { historyStory } from "../src/lib/history-insights.ts";
import { rankMovesMeaningful } from "../src/lib/change-fit.ts";
import { classifySemantics, LOW_CONFIDENCE, type SemanticType } from "../src/lib/semantics.ts";
import { recommendedRankings } from "../src/lib/recommended-rankings.ts";
import { crossInsights } from "../src/lib/cross-insights.ts";
import { isPopularRanking } from "../src/lib/home-rankings.ts";
import { THEMES } from "../src/lib/themes.ts";
import { themeLeaderFlip } from "../src/lib/theme-story.ts";
import { matrixNotes, themeProfile, themeScrollSteps } from "../src/lib/theme-scrolly.ts";
import { readerTables, themeStory } from "../src/lib/theme-stories.ts";
import { MEASURE_WORDING } from "../src/lib/measure-wording.ts";
import { RANK_PAIRS } from "../src/lib/rank-pair-list.ts";
import { narrativeEdges, nextQuestions } from "../src/lib/narrative-graph.ts";
import { moverLabels } from "../src/lib/mover-labels.ts";
import { isCountryList } from "../src/lib/entity.ts";
import { compareRankings, rankingCorrelations } from "../src/lib/ranking-correlations.ts";
import { COMPARISON_WEIGHTS, CONFOUNDERS, confounderNote, recommendedComparisons, retainedShare, strongestConfounder } from "../src/lib/comparison-score.ts";

const read = <T,>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const countries = new Map(read<{ code: string; name: string; region: string }[]>("data/countries.json").map((c) => [c.code, c]));
const isPublic = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);
const rankings = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => read<Ranking>(`data/rankings/${f}`)).filter(isPublic);

const close = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
// Re-implemented on purpose (not imported): the check must not share the engine's arithmetic.
const mult = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString("en-US");
function q(asc: number[], p: number) {
  const pos = p * (asc.length - 1), lo = Math.floor(pos);
  return lo + 1 < asc.length ? asc[lo] + (pos - lo) * (asc[lo + 1] - asc[lo]) : asc[lo];
}

// "3.8 times", "3.8×" or, for exactly 2, "twice".
const saysMultiple = (text: string, x: number) => text.includes(`${mult(x)}×`) || text.includes(`${mult(x)} times`) || (mult(x) === "2" && text.includes("twice"));

// Semantic Accuracy: words a sentence about this kind of number must never use (a price is not a score; an investment is not a price…).
const FORBIDDEN: Partial<Record<SemanticType, RegExp>> = {
  "product-price": /\bscores?\b|\bindex\b|investment|\bvalued\b/i,
  "investment-flow": /\bcosts?\b|\bprices?\b|\bscores?\b/i,
  "market-valuation": /revenue|\bsales\b|\boutput\b|\bGDP\b|\bincome\b|\bearn/i,
  "economic-output": /\bwealth\b|\bearn|\bsalar|\bwages?\b|\brich(?:er|est)?\b/i,
  "composite-score": /\bcosts?\b|\btimes as much\b|×/i,
  index: /\bcosts?\b|\btimes as much\b|×/i,
  "growth-rate": /×|\btimes\b|\btwice\b/i,
  "rate-of-change": /×|\btimes\b|\btwice\b/i,
};
// Editorial quality: stock phrases the headline engine must not fall back on, and causal claims the data cannot support.
const CLICHE = /\bleads at\b|listed total|has the highest value|across the listed entries|compared with the runner-up|above the median/i;
const CAUSAL = /\bbecause\b|\bcaus(?:e|es|ed)\b|\bdue to\b|\bdrives?\b|\bleads to\b|\bthanks to\b/i;
const JUDGEMENT = /\b(?:best|worst|better|worse)\b/i;
// Regression set for the Semantic Classification Engine: the cases the requirements name, plus past misreadings.
const GOLD: Record<string, SemanticType> = {
  "big-mac": "product-price", gasoline: "product-price", "ai-private-investment": "investment-flow", "stock-market-cap": "market-valuation",
  "gdp-nominal": "economic-output", "gdp-per-capita": "economic-output", population: "population", inflation: "rate-of-change",
  "population-growth": "growth-rate", "oil-production": "production", "oil-reserves": "wealth", "best-selling-video-game-consoles": "count",
  "customs-export-time": "duration", happiness: "composite-score", "corruption-perceptions": "composite-score", "math-scores": "composite-score",
  "stock-market-cap-gdp": "proportion", "broad-money-gdp": "proportion", "internet-speed-fixed": "performance", "forest-area-total": "geographic-area",
  "gun-homicide-rate": "frequency", "data-centers": "count", "nobel-laureates": "count", "current-account-balance": "net-balance",
  "tallest-buildings": "physical-measurement", "ai-compute-capacity": "capacity", "qs-universities": "rank-order", "fdi-inflows": "investment-flow",
};
const failures: string[] = [];
const headlines: string[] = [];
let checked = 0;
for (const r of rankings) {
  if (r.items.length < 2) continue;
  const rows = [...r.items].sort((x, y) => (r.order === "asc" ? x.value - y.value : y.value - x.value) || x.name.localeCompare(y.name));
  const vals = rows.map((x) => x.value).sort((x, y) => x - y);
  const [a, b] = rows, z = rows.at(-1)!;
  const med = q(vals, 0.5);
  const names = new Set(r.items.map((x) => x.name));
  const all = extractInsights(r, (code) => countries.get(code));
  const shown = [all[0], ...discoveryInsights(all)].filter(Boolean) as Insight[];
  for (const i of shown) {
    checked++;
    const fail = (why: string) => failures.push(`${r.id} [${i.kind}] ${why}: ${i.text}`);
    if (/NaN|Infinity|undefined|null/.test([...names].reduce((t, name) => t.split(name).join(""), i.text))) fail("unprintable number");
    for (const name of i.focus) if (!names.has(name)) fail(`focus "${name}" is not an entry`);
    const has = (s: string) => { if (!i.text.includes(s)) fail(`text lacks recomputed "${s}"`); };
    const m = i.metrics;
    try {
      switch (i.kind) {
        case "leader-gap": {
          const ratio = r.order === "asc" ? b.value / a.value : a.value / b.value;
          assert(close(m.ratio, ratio), "ratio"); if (!saysMultiple(i.text, ratio)) fail(`text lacks recomputed ${mult(ratio)}×`); break;
        }
        case "spread": {
          const hi = Math.max(...vals), lo = Math.min(...vals);
          assert(close(m.spread, hi / lo), "spread"); assert(vals.filter((v) => v === lo).length === 1, "unique lowest"); if (!saysMultiple(i.text, hi / lo)) fail(`text lacks ${mult(hi / lo)}×`); break;
        }
        case "median-multiple": {
          const x = r.order === "asc" ? med / a.value : a.value / med;
          assert(close(m.median, med), "median"); assert(close(m.multiple, x), "multiple"); if (!saysMultiple(i.text, x)) fail(`text lacks ${mult(x)}×`); break;
        }
        case "median-gap": assert(close(m.median, med), "median"); assert(close(m.gap, Math.abs(a.value - med)), "gap"); break;
        case "typical": assert(close(m.median, med), "median"); break;
        case "concentration": {
          assert(isAdditive(r) && vals[0] >= 0, "share chart on a non-additive or negative list");
          const desc = [...vals].reverse();
          const share = (desc[0] + desc[1] + desc[2]) / desc.reduce((s, v) => s + v, 0);
          assert(close(m.share, share), "share"); has(`${Math.round(share * 100)}%`); break;
        }
        case "leader-share": {
          assert(isAdditive(r) && vals[0] >= 0, "share of a non-additive or negative list");
          const share = rows[0].value / vals.reduce((t, v) => t + Math.max(0, v), 0);
          assert(close(m.share, share), "share");
          const words: [number, string][] = [[0.5, "half"], [1 / 3, "a third"], [2 / 3, "two-thirds"], [0.25, "a quarter"], [0.75, "three-quarters"]];
          const word = words.find(([, w]) => new RegExp(`(?:accounts for|about) ${w}\\b`).test(i.text));
          if (word) assert(Math.abs(share - word[0]) <= 0.015, `"${word[1]}" for ${(share * 100).toFixed(1)}%`);
          else has(`${Math.round(share * 100)}%`);
          break;
        }
        case "shared-top": { const k = rows.filter((x) => x.value === a.value).length; assert.equal(m.tied, k); has(`${k} of ${rows.length}`); break; }
        case "sign-split": { const k = vals.filter((v) => v < 0).length; assert.equal(m.negatives, k); has(`${k} of ${rows.length}`); break; }
        case "binary": { const k = vals.filter((v) => v === 1).length; assert.equal(m.yes, k); has(`${k} of ${rows.length}`); break; }
        case "regional-cluster": {
          const tally = new Map<string, number>();
          for (const x of rows.slice(0, 10)) { const g = countries.get(x.country ?? "")?.region; if (g) tally.set(g, (tally.get(g) ?? 0) + 1); }
          assert.equal(m.k, Math.max(...tally.values())); break;
        }
        case "country-concentration": {
          // Either the whole list ("4 of the 10 athletes") or its top 10 ("Six of the top 10 ports").
          const tally = new Map<string, number>();
          for (const x of m.n === 10 && /top 10/.test(i.text) ? rows.slice(0, 10) : rows) if (x.country) tally.set(x.country, (tally.get(x.country) ?? 0) + 1);
          assert.equal(m.k, Math.max(...tally.values())); break;
        }
        case "top-cluster": {
          // The gap is between the values as printed, so a reader can subtract them.
          const c = rows[2];
          assert(close(m.gap, Math.abs(parseFormatted(formatValue(r, a.value)) - parseFormatted(formatValue(r, c.value)))), "gap between printed #1 and #3");
          for (const x of [a, b, c]) has(formatValue(r, x.value));
          break;
        }
        case "creator-concentration": assert(m.k >= 2 && m.k < rows.length, "count"); has(`${m.k} of the ${rows.length}`); break;
        case "era-concentration": {
          const decade = Number(/the (\d{4})s/.exec(i.text)?.[1]);
          const k = r.items.filter((x) => { const y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(`${x.detail ?? ""} ${x.name}`); return y && Math.floor(Number(y[1]) / 10) * 10 === decade; }).length;
          assert.equal(m.k, k); break;
        }
        case "outliers": {
          const lo = q(vals, 0.25), hi = q(vals, 0.75), iqr = hi - lo;
          for (const name of i.focus) {
            const v = r.items.find((x) => x.name === name)!.value;
            assert(r.order === "asc" ? v < lo - 3 * iqr : v > hi + 3 * iqr, `${name} is not beyond the 3×IQR fence`);
          }
          break;
        }
        case "near-tie": assert(close(m.ratio, a.value / b.value) || close(m.ratio, b.value / a.value), "ratio"); break;
        case "local-currency": case "ordinal": break;
      }
      const sem = classifySemantics(r);
      const prose = [...names].sort((x, y) => y.length - x.length).reduce((t, name) => t.split(name).join("N"), i.text.replace(r.title, ""));
      const multiple = /×|\btimes\b|\btwice\b/.test(i.text);
      if (sem.confidence >= LOW_CONFIDENCE && FORBIDDEN[sem.type]?.test(prose)) fail(`wording does not fit a ${sem.type}`);
      if (multiple && !sem.relativeComparison) fail(`multiple of a ${sem.type}, which has no meaningful zero or ratio scale`);
      if (CAUSAL.test(prose)) fail("causal claim");
      if (sem.direction === "neutral" && JUDGEMENT.test(prose)) fail("value judgement on a measure with no known direction");
      if (i === shown[0]) { headlines.push(i.text); if (CLICHE.test(i.text)) fail("stock phrase in the headline"); }
      // Arithmetic the requirements forbid: multiples of scores, indices, growth rates or national-currency amounts; shares of non-additive lists.
      if (multiple && /rank|score|index|rating|performer|celsius|fahrenheit|growth|change|inflation|interest|yield|return|balance/i.test(`${r.unit} ${r.title}`)) fail("multiple of a non-quantity");
      if (/\blcu\b|local currency/i.test(`${r.title} ${r.unit} ${r.source.name}`) && (multiple || /accounts? for/.test(i.text))) fail("compares national-currency amounts");
      if (/accounts? for/.test(i.text) && !isAdditive(r)) fail("share of a non-additive list");
      if (z.value === a.value && i.kind !== "shared-top" && i.kind !== "binary" && i.kind !== "ordinal" && i.kind !== "local-currency" && /highest|lowest|tops/.test(i.text) && !/share/.test(i.text)) fail("names a leader of a constant list");
    } catch (error) {
      fail((error as Error).message);
    }
  }
}
// Change-over-time findings need the publisher's annual series (fetched at render time), so their rules are checked here on a
// synthetic series with known answers: recounted positions, a new #1, the biggest climber, no "#1 every year" for a tie.
{
  const codes = Array.from({ length: 30 }, (_, i) => `C${String(i).padStart(2, "0")}`);
  const series = new Map<number, Map<string, number>>();
  for (let y = 2015; y <= 2025; y++) series.set(y, new Map(codes.map((c, i) => [c, 100 - i])));
  series.get(2025)!.set("C05", 200); // C05 climbs #6 → #1
  series.get(2025)!.set("C25", 99.5); // C25 climbs #26 → #3 (behind C05 and C00)
  series.get(2015)!.delete("C29"); // missing in the base year: excluded from the comparison
  const r = { id: "synthetic", title: "Synthetic", unit: "units", prefix: "", suffix: "", decimals: 1, order: "desc", year: 2025, source: { kind: "manual", name: "Synthetic" },
    items: codes.map((c) => ({ name: c, country: c, value: series.get(2025)!.get(c)! })) } as unknown as Ranking;
  const h = historyStory(r, series, 1, (c) => c);
  const kinds = new Map(h?.insights.map((i) => [i.kind, i]) ?? []);
  const expect = (ok: boolean, why: string) => { checked++; if (!ok) failures.push(`synthetic history: ${why}`); };
  expect(h?.from === 2015 && h.count === 29, `compares 29 countries from 2015 (got ${h?.from}, ${h?.count})`);
  expect(kinds.get("lead-change")?.text.startsWith("C05 has overtaken C00") === true, "new #1 is C05 over C00");
  expect(kinds.get("climber")?.text.startsWith("C25 climbed from #26 to #3") === true, `biggest climber C25 #26→#3 (${kinds.get("climber")?.text})`);
  expect(h?.insights[0].kind === "lead-change", "a new #1 outranks other change findings");
  const tied = new Map([...series].map(([y, v]) => [y, new Map([...v].map(([c, x]) => [c, c < "C03" ? 500 : x]))]));
  const ht = historyStory({ ...r, items: r.items.map((i) => ({ ...i, value: tied.get(2025)!.get(i.country!)! })) }, tied, 1, (c) => c);
  expect(!ht?.insights.some((i) => i.kind === "lead-change" || i.kind === "lead-held"), "no leader story when #1 is a tie");
  // Convergence and a turning point: values spread 1–30 in 2015 and squeeze toward 20–29 by 2025; the median climbs to 2020, then falls.
  const conv = new Map<number, Map<string, number>>();
  for (let y = 2015; y <= 2025; y++) {
    const t = (y - 2015) / 10, bump = 1 + 0.5 * (1 - Math.abs(y - 2020) / 5);
    conv.set(y, new Map(codes.map((c, i) => [c, ((1 + i) * (1 - t) + (20 + i * 0.3) * t) * bump])));
  }
  const rc = { ...r, items: codes.map((c) => ({ name: c, country: c, value: conv.get(2025)!.get(c)! })) } as Ranking;
  const hc = historyStory(rc, conv, 1, (c) => c);
  const kc = new Map(hc?.insights.map((i) => [i.kind, i]) ?? []);
  const g = (v: Map<string, number>) => { const xs = [...v.values()].sort((a, b) => a - b); return q(xs, 0.9) / q(xs, 0.1); };
  expect(kc.has("convergence") && !kc.has("divergence"), "spread that narrows is convergence");
  expect(Math.abs((kc.get("convergence")?.metrics.g0 ?? 0) - g(conv.get(2015)!)) < 1e-9, "convergence ratio recomputed for 2015");
  expect(kc.get("turning-point")?.metrics.turnYear === 2020, `median turns in 2020 (got ${kc.get("turning-point")?.metrics.turnYear})`);
  // Rank stories only where they fit (src/lib/change-fit.ts): a growth rate gets no section; a reshuffled order gets no climbers.
  expect(historyStory({ ...r, title: "Synthetic growth (annual %)", unit: "annual %" } as Ranking, series, 1, (c) => c) === null, "no change section for a growth rate");
  const shuffled = new Map([...series].map(([y, v]) => [y, new Map([...v].map(([c, x], i) => [c, y === 2025 ? ((i * 17) % 30) : x]))]));
  const hs = historyStory({ ...r, items: r.items.map((i) => ({ ...i, value: shuffled.get(2025)!.get(i.country!)! })) }, shuffled, 1, (c) => c);
  expect(!hs?.insights.some((i) => ["lead-change", "climber", "faller", "movers", "turnover"].includes(i.kind)), "no position findings when the order reshuffles");
  expect(!rankMovesMeaningful(new Map(codes.map((c, i) => [c, i + 1])), new Map(codes.map((c, i) => [c, i + 1]))).ok, "no movers when nothing moved");
}
for (const [id, want] of Object.entries(GOLD)) {
  const r = rankings.find((x) => x.id === id);
  checked++;
  if (!r) failures.push(`semantic gold set: ${id} is not a public ranking`);
  else if (classifySemantics(r).type !== want) failures.push(`semantic gold set: ${id} classified ${classifySemantics(r).type}, expected ${want}`);
}
// Recommendations (Dataset relations): every related pick carries a reason, never a gated or low-confidence dataset, and never
// describes output per person as earnings.
for (const id of Object.keys(GOLD)) {
  const r = rankings.find((x) => x.id === id);
  if (!r) continue;
  for (const x of recommendedRankings(r, rankings)) {
    checked++;
    const s = classifySemantics(x.ranking);
    if (!x.reason) failures.push(`recommendation ${id} → ${x.ranking.id}: no reason`);
    if (x.relation !== "popular" && (s.confidence < LOW_CONFIDENCE || ["local-currency-amount", "projection", "binary-indicator"].includes(s.type))) failures.push(`recommendation ${id} → ${x.ranking.id}: ${s.type} (${s.confidence})`);
    if (/earn|income/i.test(x.reason) && s.type === "economic-output" && x.relation === "contextualizes") failures.push(`recommendation ${id} → ${x.ranking.id}: output described as earnings`);
  }
}
// "What it means" lines: arithmetic on the same rows, re-derived here.
for (const r of rankings) {
  for (const i of extractInsights(r, (c) => countries.get(c))) {
    if (!i.implication) continue;
    checked++;
    const where = `implication ${r.id} ${i.kind}`;
    if (CAUSAL.test(i.implication) || JUDGEMENT.test(i.implication)) failures.push(`${where}: causal or value wording: ${i.implication}`);
    if (i.kind === "leader-share" && !(i.metrics.share > 0.5)) failures.push(`${where}: "more than the rest combined" with share ${i.metrics.share}`);
    if (i.kind === "concentration" && !i.implication.includes(`remaining ${100 - Math.round(i.metrics.share * 100)}%`)) failures.push(`${where}: ${i.implication}`);
    if (i.kind === "regional-cluster") {
      const m = /Outside (?:the )?(.+?), the (?:highest|lowest|first) is (.+?) at #(\d+)/.exec(i.implication);
      const sorted = [...r.items].sort((x, y) => (r.order === "asc" ? x.value - y.value : y.value - x.value));
      const region = m?.[1] === "Americas" ? "Americas" : m?.[1];
      // The named country is outside the region, no entry with a strictly better value is, and the rank is the displayed one
      // (src/lib/format.ts: ties share a rank).
      const named = sorted.find((x) => x.country && i.implication!.includes(` ${countries.get(x.country)?.name} at #`));
      const better = (x: (typeof sorted)[number]) => named !== undefined && (r.order === "asc" ? x.value < named.value : x.value > named.value);
      const outside = (x: (typeof sorted)[number]) => !!x.country && !!countries.get(x.country)?.region && countries.get(x.country)!.region !== region;
      const shownRank = named && ranked(r).find((x) => x.name === named.name)?.rank;
      if (!m || !named || !outside(named) || sorted.some((x) => better(x) && outside(x)) || shownRank !== Number(m[3])) failures.push(`${where}: ${i.implication}`);
    }
  }
}
// LLM rewrite guard (src/lib/headline-polish.ts): wording may change, numbers and names may not.
{
  const h = "A Big Mac costs 3.8 times as much in Switzerland as in Indonesia";
  const cases: [string, boolean][] = [
    ["In Switzerland a Big Mac costs 3.8 times as much as in Indonesia", true],
    ["A Big Mac costs 4 times as much in Switzerland as in Indonesia", false],
    ["A Big Mac costs 3.8 times as much in Switzerland as in Indonesia because of wages", false],
    ["A Big Mac costs 3.8 times as much in Switzerland as in Indonesia, the worst gap", false],
    ["A Big Mac costs 3.8 times as much in Switzerland as elsewhere", false],
    ["A Big Mac costs 3.8 times as much in Switzerland as in Indonesia.", false],
  ];
  for (const [c, want] of cases) { checked++; if (checkPolish(h, c, ["Switzerland", "Indonesia"]).ok !== want) failures.push(`polish guard: "${c}" should be ${want ? "accepted" : "rejected"}`); }
  if (existsSync("data/editorial/headline-polish.json")) {
    for (const [id, e] of Object.entries(read<Record<string, { original: string; polished: string; names: string[] }>>("data/editorial/headline-polish.json"))) {
      checked++;
      if (!checkPolish(e.original, e.polished, e.names).ok) failures.push(`headline-polish ${id}: stored rewrite fails the guard`);
    }
  }
}
// Cross-dataset insights: every association is recomputed here (own ranks, own Pearson-on-ranks), checked against the gates
// (same or adjacent years, ≥ 40 shared countries, both measures ratios, both halves agree) and worded as an association.
{
  const editorial = new Set([...THEMES.flatMap((t) => t.rankingIds), ...RANK_PAIRS.flatMap((p) => [p.a, p.b])]);
  const pool = rankings.filter((r) => !r.scope && (isPopularRanking(r.id) || editorial.has(r.id)));
  const ranksOf = (xs: number[]) => xs.map((v) => { const above = xs.filter((y) => y > v).length, same = xs.filter((y) => y === v).length; return above + (same + 1) / 2; });
  const pearson = (x: number[], y: number[]) => {
    const mx = x.reduce((s, v) => s + v, 0) / x.length, my = y.reduce((s, v) => s + v, 0) / y.length;
    let sxy = 0, sxx = 0, syy = 0;
    x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
    return sxy / Math.sqrt(sxx * syy);
  };
  const found = crossInsights(pool, (c) => countries.get(c)?.name);
  for (const x of found) {
    checked++;
    const where = `cross ${x.kind} ${x.a.id} × ${x.b.id}`;
    const ma = new Map(x.a.items.map((i) => [i.country!, i.value])), mb = new Map(x.b.items.map((i) => [i.country!, i.value]));
    const codes = [...ma.keys()].filter((c) => mb.has(c));
    const rho = pearson(ranksOf(codes.map((c) => ma.get(c)!)), ranksOf(codes.map((c) => mb.get(c)!)));
    if (codes.length !== x.metrics.n || codes.length < 40) failures.push(`${where}: n ${x.metrics.n} vs ${codes.length}`);
    if (Math.abs(rho - x.metrics.rho) > 1e-9) failures.push(`${where}: ρ ${x.metrics.rho} recomputed ${rho}`);
    if (Math.abs(x.a.year - x.b.year) > 1) failures.push(`${where}: years ${x.a.year} and ${x.b.year}`);
    if (!classifySemantics(x.a).ratio || !classifySemantics(x.b).ratio) failures.push(`${where}: a total is compared (size effect)`);
    if (Math.sign(x.metrics.half1) !== Math.sign(rho) || Math.sign(x.metrics.half2) !== Math.sign(rho)) failures.push(`${where}: halves disagree`);
    if (CAUSAL.test(x.text) || JUDGEMENT.test(x.text)) failures.push(`${where}: causal or value wording: ${x.text}`);
    if (x.kind === "association" && !x.text.includes(`ρ = ${rho.toFixed(2)}`)) failures.push(`${where}: ρ not shown: ${x.text}`);
    if (x.kind === "pattern-breaker" && !(x.text.includes(`#${x.metrics.ra} `) && x.text.includes(`#${x.metrics.rb} `))) failures.push(`${where}: ranks not in text: ${x.text}`);
  }
  console.log(`Cross-dataset insights: ${found.length} findings (${found.filter((x) => x.kind === "pattern-breaker").length} pattern breakers) from ${pool.length} rankings.`);
}
// Direction (src/lib/semantics.ts) and the movers' wording (src/lib/mover-labels.ts): a harm word inside a response to it is not
// "more is worse", ranks where 1 is best invert, and "moved up" is called worse only where #1 is the bad end.
{
  const DIRECTION: Record<string, string> = {
    unemployment: "higher-is-worse", "gun-homicide-rate": "higher-is-worse", happiness: "higher-is-better", "rule-of-law-index-2026": "higher-is-better",
    "firms-monitoring-emissions": "neutral", "firms-energy-management": "neutral", "refugees-hosted": "neutral", "wbx-lp-lpi-ovrl-rk-lb": "higher-is-worse",
  };
  for (const [id, want] of Object.entries(DIRECTION)) {
    const r = rankings.find((x) => x.id === id);
    if (r && classifySemantics(r).direction !== want) failures.push(`direction ${id}: ${classifySemantics(r).direction}, expected ${want}`);
  }
  const cases: [Parameters<typeof moverLabels>[0], RegExp][] = [
    [{ order: "desc", direction: "higher-is-worse" }, /^Worsened/], [{ order: "asc", direction: "higher-is-worse" }, /^Improved/],
    [{ order: "desc", direction: "higher-is-better" }, /^Improved/], [{ order: "asc", direction: "higher-is-better" }, /^Worsened/],
    [{ order: "desc", direction: "neutral" }, /^Moved up/],
  ];
  for (const [input, want] of cases) if (!want.test(moverLabels(input).up)) failures.push(`mover labels ${JSON.stringify(input)}: "${moverLabels(input).up}"`);
}
// Narrative Graph (src/lib/narrative-graph.ts): every "Next question" edge carries its evidence, statistical edges are recomputed,
// questions stay questions without causal wording, and the cards on one page ask different kinds of question. Checked on the
// popular rankings, the semantic gold set and every curated pair (the full catalogue takes too long for prebuild).
{
  const ids = new Set([...Object.keys(GOLD), ...RANK_PAIRS.flatMap((p) => [p.a, p.b]), ...rankings.filter((r) => isPopularRanking(r.id)).map((r) => r.id)]);
  let edges = 0;
  for (const r of rankings.filter((x) => ids.has(x.id))) {
    const picks = nextQuestions(narrativeEdges(r, rankings));
    if (new Set(picks.map((e) => e.type)).size !== picks.length) failures.push(`next questions ${r.id}: repeated relation type`);
    for (const e of picks) {
      edges++; checked++;
      const where = `next question ${r.id} → ${e.to.id} (${e.type})`;
      if (!e.reason || !e.question.endsWith("?")) failures.push(`${where}: missing reason or not a question`);
      // Data-specific questions: a named list's question names its own first entry, never the answer from the other table.
      const first = ranked(r)[0];
      // The other measure is named in words that read inside a sentence (questionLabel), never a placeholder or database punctuation.
      if (/the next list|—|\s[,?]|,\?|\(\)/.test(e.question) || /:/.test(e.question.replace(/“[^”]*”/g, ""))) failures.push(`${where}: question label not cleaned: ${e.question}`);
      if (first && (e.type === "TEMPORAL_CHANGE" || (isCountryList(r) && isCountryList(e.to))) && !e.question.includes(first.name)) failures.push(`${where}: question does not name ${first.name}`);
      if (CAUSAL.test(e.question) || CAUSAL.test(e.reason.replace("an association, not a cause", "")) || JUDGEMENT.test(e.question)) failures.push(`${where}: causal or value wording`);
      if ((e.to.scope ?? "") !== (r.scope ?? "")) failures.push(`${where}: crosses scope`);
      if (e.type === "CORRELATES") {
        const c = compareRankings(r, e.to);
        if (!c || Math.abs(c.rho - e.basis!.rho) > 1e-9 || Math.abs(c.rho) < 0.6 || Math.abs(c.rho) > 0.9 || c.count < 30) failures.push(`${where}: ρ ${e.basis?.rho} not recomputed`);
        if (!/association, not a cause/.test(e.reason)) failures.push(`${where}: correlation not labelled as association`);
        // Not mostly explained by economy size, population or income (src/lib/comparison-score.ts).
        const lookup = (id: string) => rankings.find((x) => x.id === id);
        if (c && retainedShare(c.rho, strongestConfounder(r, e.to, lookup, c.rho)) < 0.5) failures.push(`${where}: association mostly a common factor`);
      }
      if (e.type === "RANK_REVERSAL" && !(e.basis && e.basis.rho < 0.5 && RANK_PAIRS.some((p) => [p.a, p.b].includes(r.id) && [p.a, p.b].includes(e.to.id)))) failures.push(`${where}: not a curated pair with ρ < 0.5`);
    }
  }
  console.log(`Narrative graph: ${edges} next-question edges across ${ids.size} rankings.`);
}
// Comparison recommendations ("Same countries in other rankings"): weights sum to 1, every score and criterion is in [0, 1],
// the lead cards are not near-copies of each other, and each printed partial ρ is recomputed here with Pearson-on-ranks
// residuals (a different formula from the engine's closed form) on the countries all three tables list.
{
  const byId = new Map(rankings.map((r) => [r.id, r]));
  const sum = Object.values(COMPARISON_WEIGHTS).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-9) failures.push(`comparison weights sum to ${sum}`);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const pearson = (x: number[], y: number[]) => { const mx = avg(x), my = avg(y); let c = 0, vx = 0, vy = 0; x.forEach((_, i) => { c += (x[i] - mx) * (y[i] - my); vx += (x[i] - mx) ** 2; vy += (y[i] - my) ** 2; }); return c / Math.sqrt(vx * vy); };
  const ranksOf = (xs: number[], asc: boolean) => { const idx = xs.map((v, i) => ({ v, i })).sort((p, q) => asc ? p.v - q.v : q.v - p.v); const out: number[] = []; for (let s = 0; s < idx.length;) { let e = s + 1; while (e < idx.length && idx[e].v === idx[s].v) e++; for (let k = s; k < e; k++) out[idx[k].i] = (s + 1 + e) / 2; s = e; } return out; };
  const residual = (y: number[], x: number[]) => { const mx = avg(x), my = avg(y); const b = x.reduce((s, _, i) => s + (x[i] - mx) * (y[i] - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0); return y.map((v, i) => v - my - b * (x[i] - mx)); };
  const values = (r: Ranking) => new Map(r.items.map((i) => [i.country!, i.value]));
  let notes = 0;
  const ids = [...new Set(["ai-private-investment", "gdp-nominal", "population", "gdp-per-capita", ...rankings.filter((r) => isPopularRanking(r.id)).map((r) => r.id)])];
  for (const id of ids) {
    const r = byId.get(id);
    if (!r) continue;
    const scored = recommendedComparisons(r, rankingCorrelations(r, rankings), (x) => byId.get(x));
    for (const c of scored) {
      if (!(c.score >= 0 && c.score <= 1) || Object.values(c.criteria).some((v) => !(v >= 0 && v <= 1))) failures.push(`comparison ${r.id} → ${c.ranking.id}: score out of range`);
    }
    const lead = scored.slice(0, 3);
    for (let i = 0; i < lead.length; i++) for (let j = i + 1; j < lead.length; j++) {
      const d = compareRankings(lead[i].ranking, lead[j].ranking);
      if (d && Math.abs(d.rho) >= 0.95) failures.push(`comparison ${r.id}: lead cards ${lead[i].ranking.id} and ${lead[j].ranking.id} are near-copies`);
    }
    for (const c of scored.filter((x) => confounderNote(x.rho, x.confounder))) {
      const f = byId.get(c.confounder!.id)!;
      if (!CONFOUNDERS.some((x) => x.id === f.id)) failures.push(`comparison ${r.id} → ${c.ranking.id}: unknown factor`);
      const [va, vb, vc] = [r, c.ranking, f].map(values);
      const codes = [...va.keys()].filter((k) => vb.has(k) && vc.has(k));
      const [ra, rb, rc] = [[va, r], [vb, c.ranking], [vc, f]].map(([m, x]) => ranksOf(codes.map((k) => (m as Map<string, number>).get(k)!), (x as Ranking).order === "asc"));
      const partial = pearson(residual(ra, rc), residual(rb, rc));
      notes++; checked++;
      if (codes.length !== c.confounder!.n || Math.abs(partial - c.confounder!.partial) > 1e-6) failures.push(`comparison ${r.id} → ${c.ranking.id}: partial ρ ${c.confounder!.partial} (n ${c.confounder!.n}) ≠ recomputed ${partial} (n ${codes.length})`);
      if (!confounderNote(c.rho, c.confounder)!.includes(c.confounder!.partial.toFixed(2))) failures.push(`comparison ${r.id} → ${c.ranking.id}: note does not print the partial ρ`);
    }
  }
  console.log(`Comparison scores: ${notes} common-factor notes recomputed across ${ids.length} rankings.`);
}
// Narrative variety: the share of headlines built on the same sentence frame (names and numbers removed). Reported, and a
// frame used by more than a quarter of numeric headlines fails: the page would read machine-made.
{
  const frame = (t: string) => t.replace(/[\d.,$%×–-]+[A-Za-z]*/g, "#").replace(/\b[A-Z][\w’'.&-]*(?: [A-Z][\w’'.&-]*)*/g, "N").split(" ").slice(0, 5).join(" ");
  const tally = new Map<string, number>();
  for (const h of headlines) tally.set(frame(h), (tally.get(frame(h)) ?? 0) + 1);
  const top = [...tally].sort((x, y) => y[1] - x[1]).slice(0, 5);
  const numeric = headlines.length;
  for (const [f, k] of top) if (k / numeric > 0.25) failures.push(`headline frame "${f}…" is used by ${Math.round((k / numeric) * 100)}% of headlines`);
  console.log(`Headline frames (top 5 of ${tally.size} across ${headlines.length} headlines): ${top.map(([f, k]) => `"${f}…" ${k}`).join("; ")}`);
  const low = rankings.filter((r) => classifySemantics(r).confidence < LOW_CONFIDENCE).length;
  console.log(`Semantic classification: ${rankings.length - low} confident, ${low} low-confidence (neutral wording).`);
}
// Theme scrollytelling (src/lib/theme-scrolly.ts): every "#k" and count a step prints must be a cell of the rows and chapters
// it highlights, in a matrix rebuilt here from the raw items (positions = 1 + entries strictly ahead, the site's tie rule).
for (const t of THEMES) {
  const rs = t.rankingIds.map((id) => rankings.find((r) => r.id === id)).filter((r): r is Ranking => Boolean(r));
  const tables = rs.filter((r) => isCountryList(r) && r.items.every((i) => i.country));
  if (tables.length < 3) continue;
  const posOf = tables.map((r) => new Map(ranked(r).map((e) => [e.country!, e.rank])));
  const codes = [...new Set(tables.flatMap((r) => r.items.map((i) => i.country!)))];
  const rows = codes.map((code) => { const ranks = posOf.map((m) => m.get(code)); return { code, name: countries.get(code)?.name ?? code, flag: "", ranks, top10: ranks.filter((k) => k !== undefined && k <= 10).length }; })
    .filter((r) => r.top10 >= 2).sort((a, b) => b.top10 - a.top10 || a.ranks.reduce<number>((x, k) => x + (k ?? 999), 0) - b.ranks.reduce<number>((x, k) => x + (k ?? 999), 0) || a.name.localeCompare(b.name)).slice(0, 12);
  if (rows.length < 3) continue;
  const m = { columns: tables.map((r) => ({ ranking: r, label: r.short ?? r.title, worse: false, n: r.items.length })), rows };
  // The home profile's reading (themeProfile): every table has its wording, "#1 = most" holds, each printed figure is the raw
  // row's, and whoever the sentence says has more does, by the raw figures ("far" only at double or beyond).
  for (const r of tables) if (!MEASURE_WORDING[r.id] || r.order !== "desc" || !MEASURE_WORDING[r.id].more.includes("{c}")) failures.push(`measure wording: ${r.id} (${t.id}) is missing, malformed or lists low values first`);
  const p = themeProfile(m);
  if (p) {
    checked++;
    const raw = (id: string, code: string) => tables.find((r) => r.id === id)!.items.find((i) => i.country === code)?.value;
    for (const c of p.countries) p.cols.forEach((col, i) => {
      const v = raw(col.id, c.code);
      if ((v === undefined ? undefined : formatValue(tables.find((r) => r.id === col.id)!, v)) !== c.values[i]) failures.push(`theme profile ${t.id}: ${c.code} on ${col.id} prints ${c.values[i]}, raw ${v}`);
    });
    if (!p.reading) failures.push(`theme profile ${t.id}: no reading`);
    else {
      for (const [code, id] of p.marks) {
        const [win, lose] = [raw(id, code)!, raw(id, p.countries.find((c) => c.code !== code)!.code)!];
        const [before, after] = MEASURE_WORDING[id].more.split("{far}");
        // The template's words between its slots, and the winner's name in the same clause.
        const words = (after ?? before).split("{c}").sort((x, y) => y.length - x.length)[0].trim();
        const clause = p.reading.split(/, (?:while|but) /).find((x) => x.includes(words));
        if (!(win > lose) || !clause?.includes(countries.get(code)!.name)) failures.push(`theme profile ${t.id}: "${p.reading}" disagrees with ${id} (${win} against ${lose})`);
        if (after !== undefined && clause?.includes(`far ${words}`) && win < 2 * lose) failures.push(`theme profile ${t.id}: "far" on ${id} for ${win} against ${lose}`);
      }
      if (CAUSAL.test(p.reading) || JUDGEMENT.test(p.reading)) failures.push(`theme profile ${t.id}: causal or value wording`);
    }
    if (p.next && !tables.some((r) => r.id === p.next!.id)) failures.push(`theme profile ${t.id}: next question has no table`);
  }
  const steps = themeScrollSteps(m, themeLeaderFlip(rs));
  const told = themeStory(t.id, m, (c) => countries.get(c)?.name);
  const story = told?.steps;
  // Countries in the first ten of `r` and of another table, over the full tables (not the matrix's 12 rows).
  const heldIn = (i: number) => codes.filter((c) => (posOf[i].get(c) ?? 99) <= 10 && posOf.some((p, j) => j !== i && (p.get(c) ?? 99) <= 10)).length;
  const heldStep = steps.find((s) => s.chapter === "held");
  const heldCount = heldStep && heldIn(tables.findIndex((r) => r.id === heldStep.cols[0]));
  if (heldStep && !heldStep.title.startsWith(`${heldCount} of the first ten`)) failures.push(`theme scrolly ${t.id}: "${heldStep.title}", recount ${heldCount}`);
  if (!told || !story) console.warn(`Theme story ${t.id}: a claim no longer holds in the data; the page shows the generic steps.`);
  else {
    const raw = (id: string) => new Map(tables.find((r) => r.id === id)!.items.map((i) => [i.country!, i.value]));
    // Bars recounted by position (the upper half of a sorted list), not by the engine's medians. cols = base table, then bars.
    for (const s of story) if (s.bars) {
      const base = raw(s.cols[0]);
      if (s.bars.length !== s.cols.length - 1) failures.push(`theme story ${t.id}: bars and chapters do not match`);
      s.bars.forEach((bar, b) => {
        const other = raw(s.cols[b + 1]), shared = [...base.keys()].filter((c) => other.has(c));
        const upper = (v: Map<string, number>) => new Set(shared.filter((c) => shared.filter((o) => v.get(o)! >= v.get(c)!).length <= shared.length / 2));
        const high = upper(base), alsoHigh = upper(other);
        const k = [...high].filter((c) => alsoHigh.has(c)).length;
        if (bar.k !== k || bar.n !== high.size) failures.push(`theme story ${t.id}: ${s.cols[b + 1]} bar ${bar.k} of ${bar.n}, recount ${k} of ${high.size}`);
      });
    }
    // Every figure in a step is the printed value of a row and chapter it highlights (or of the lead country's, for a
    // comparison), a table's length, a reference year, or one of the fixed numbers in the measures' own definitions.
    const lead = story[0].rows[0];
    const FIXED = new Set(["100", "100%", "15", "65"]);
    for (const s of story) {
      const shown = tables.filter((r) => s.cols.includes(r.id));
      const printed = shown.flatMap((r) => r.items.filter((i) => i.country === lead || s.rows.includes(i.country!)).map((i) => formatValue(r, i.value)));
      // Two shares of one whole added up for a named country (stacked bars).
      if (s.compare?.parts) for (const c of s.rows) printed.push(formatValue(shown[0], shown.reduce((x, r) => x + r.items.find((i) => i.country === c)!.value, 0)));
      if (s.compare) {
        const { rows: bars, missing, parts } = s.compare;
        const measured = (parts ? s.cols : s.cols.slice(-1)).map((id) => tables.find((r) => r.id === id)!);
        const ten = [...tables.find((r) => r.id === "oil-production")!.items].sort((x, y) => y.value - x.value).slice(0, 10).map((i) => i.country!);
        const total = (c: string) => { const v = measured.map((r) => r.items.find((i) => i.country === c)?.value); return v.includes(undefined) ? undefined : (v as number[]).reduce((x, y) => x + y, 0); };
        const want = ten.filter((c) => total(c) !== undefined).sort((x, y) => total(y)! - total(x)!);
        if (bars.map((b) => `${b.code} ${b.value}`).join() !== want.map((c) => `${c} ${formatValue(measured[0], total(c)!)}`).join() || missing.length !== ten.length - want.length) failures.push(`theme story ${t.id} "${s.chapter}": compared countries differ from the tables`);
        const max = measured[0].suffix.trim() === "%" ? 100 : total(want[0])!;
        if (bars.some((b) => Math.abs(b.widths.reduce((x, y) => x + y, 0) - (total(b.code)! / max) * 100) > 1e-6 || b.on !== s.rows.includes(b.code))) failures.push(`theme story ${t.id} "${s.chapter}": bar lengths or accents`);
      }
      const other = new Set(shown.flatMap((r) => [String(r.items.length), String(r.year)]));
      for (const [fig] of `${s.title} ${s.text}`.replace(/#\d+(?: of \d+)?|H100s/g, "").matchAll(/-?\$?\d[\d,.]*(?<=\d)[BTMK%]?/g))
        if (!printed.some((v) => v === fig || v.startsWith(`${fig} `)) && !other.has(fig) && !FIXED.has(fig)) failures.push(`theme story ${t.id} "${s.chapter}": ${fig} is not a highlighted value`);
      for (const c of s.rows) if (!told.matrix.rows.some((r) => r.code === c)) failures.push(`theme story ${t.id} "${s.chapter}": ${c} has no row`);
      if (!s.reader) continue;
      for (const row of readerTables(m, s.cols, (c) => countries.get(c)?.name).rows) row.cells.forEach((cell, i) => {
        const r = tables.find((x) => x.id === s.cols[i])!;
        const v = r.items.find((x) => x.country === row.code)?.value;
        if (v === undefined ? cell !== null : cell?.rank !== 1 + r.items.filter((x) => x.value > v).length || cell.value !== formatValue(r, v)) failures.push(`theme story ${t.id}: reader row ${row.code} on ${r.id}`);
      });
    }
    const notes = matrixNotes(m).join(" ");
    if (!notes.includes(`first ten of ${rows[0].top10} of the ${tables.length} tables`) || (heldStep && !notes.includes(`${heldCount === 10 ? "All ten" : heldCount} of the first ten on`))) failures.push(`theme story ${t.id}: table notes "${notes}"`);
  }
  for (const st of [...steps, ...(story ?? [])]) {
    checked++;
    const cells = new Set((told?.matrix.rows ?? rows).filter((r) => st.rows.includes(r.code)).flatMap((r) => r.ranks.filter((k, i) => k !== undefined && st.cols.includes(tables[i].id)).map(String)));
    // The title is a finding too: its positions and counts are checked like the text's.
    const said = `${st.title}. ${st.text} ${st.ask ?? ""}`;
    const shown = [...said.matchAll(/#(\d+)/g)].map((x) => x[1]);
    // "#171 of 185": the denominator is the table's length, not a position.
    const lengths = new Set(tables.map((r) => String(r.items.length)));
    const ofs = [...said.matchAll(/#\d+ of (\d+)/g)].map((x) => x[1]);
    if (ofs.some((n) => !lengths.has(n))) failures.push(`theme scrolly ${t.id} "${st.chapter}": "of ${ofs.join(",")}" is not a table length`);
    if (shown.some((k) => !cells.has(k))) failures.push(`theme scrolly ${t.id} "${st.chapter}": ${shown.join(",")} not all in highlighted cells`);
    if (CAUSAL.test(said) || JUDGEMENT.test(said)) failures.push(`theme scrolly ${t.id} "${st.chapter}": causal or value wording`);
  }
  if (steps.length) {
    const first = rows[0];
    if (!steps[0].title.includes(`first ten of ${first.top10} of the ${tables.length} tables`)) failures.push(`theme scrolly ${t.id}: first step count`);
  }
}
// Theme leader flips (src/lib/theme-story.ts): recount both tables from the raw items. X must be the sole maximum of A and Y of
// B, each in the other's top 3, and the printed multiple must be Y's value over X's in B.
for (const t of THEMES) {
  const rs = t.rankingIds.map((id) => rankings.find((r) => r.id === id)).filter((r): r is Ranking => Boolean(r));
  const f = themeLeaderFlip(rs);
  if (!f) continue;
  const val = (r: Ranking, code: string) => r.items.find((i) => i.country === code)?.value ?? NaN;
  const top3 = (r: Ranking) => [...r.items].sort((p, q) => q.value - p.value).slice(0, 3).map((i) => i.country);
  const maxOf = (r: Ranking) => Math.max(...r.items.map((i) => i.value));
  const xa = val(f.a, f.x.code), ya = val(f.a, f.y.code), xb = val(f.b, f.x.code), yb = val(f.b, f.y.code);
  const solo = (r: Ranking, v: number) => v === maxOf(r) && r.items.filter((i) => i.value === v).length === 1;
  if (!solo(f.a, xa) || !solo(f.b, yb)) failures.push(`theme ${t.id}: flip leaders are not the sole #1 of ${f.a.id} / ${f.b.id}`);
  if (!top3(f.a).includes(f.y.code) || !top3(f.b).includes(f.x.code)) failures.push(`theme ${t.id}: flip rivals are not in each other's top 3`);
  const m = yb / xb;
  const shown = Number(f.figure.replace(/[×,]/g, ""));
  if (Math.abs(shown - (m >= 10 ? Math.round(m) : Math.round(m * 10) / 10)) > 1e-9) failures.push(`theme ${t.id}: flip figure ${f.figure} != ${m.toFixed(2)}`);
  if (!(xa > ya && yb > xb && m >= xa / ya)) failures.push(`theme ${t.id}: flip order is wrong`);
  console.log(`Theme flip ${t.id}: ${f.a.id} → ${f.b.id}, ${f.figure}`);
}
// Opening screen of a ranking page (FR-182): the title never states the conclusion, the conclusion is printed at most once, every
// key-data row is a real row of the table, and a question is answered by #1 right under it.
for (const r of rankings) {
  const found = extractInsights(r, (code) => countries.get(code));
  const [best] = found;
  const o = rankingOpening(r, found);
  const fail = (why: string) => failures.push(`opening ${r.id}: ${why}`);
  checked++;
  if (best && o.title === best.text) fail("the title repeats the conclusion");
  if (o.sentence && (o.figure || o.rows.length)) fail("the conclusion sentence repeats the key data");
  if (best && !o.sentence && !o.figure && !o.rows.length) fail("no key data");
  for (const x of o.rows) {
    const item = r.items.find((i) => i.name === x.name);
    if (!item) { fail(`"${x.name}" is not an entry`); continue; }
    const place = 1 + r.items.filter((i) => (r.order === "asc" ? i.value < item.value : i.value > item.value)).length;
    if (x.rank !== place) fail(`${x.name} is #${place}, not #${x.rank}`);
  }
  const leader = ranked(r)[0].name;
  if (o.kicker && !o.rows.some((x) => x.name === leader) && !o.sentence?.includes(leader)) fail(`the question is not answered by ${leader}`);
  if (o.aside) {
    const held = r.items.map((i) => Math.max(0, i.value)).sort((x, y) => y - x), sum = held.reduce((x, y) => x + y, 0);
    const pct = (k: number) => `${Math.round((held.slice(0, k).reduce((x, y) => x + y, 0) / sum) * 100)}%`;
    if (o.figure?.value !== pct(1) || !o.aside.endsWith(` ${pct(3)}`)) fail(`shares ${o.figure?.value} / "${o.aside}", recount ${pct(1)} and ${pct(3)}`);
  }
  if (o.figure && /undefined|NaN/.test(`${o.figure.value} ${o.figure.caption}`)) fail("unprintable figure");
}
// Order of disclosure (FR-187): after the main finding the stronger scene comes first, the twist included; the medians of the two
// ends wait while two particular findings exist; one country's two different facts are not taken for one.
{
  const beat = (key: string, role: "evidence" | "twist", score: number, descriptive = false) => ({ key, role, score, descriptive });
  const order = (bs: ReturnType<typeof beat>[]) => planStory(bs).scenes.map((b) => b.key).join(" ");
  const tell = (got: string, want: string) => { if (got !== want) failures.push(`story order: "${got}", expected "${want}"`); };
  tell(order([beat("gap", "evidence", 0.65), beat("share", "evidence", 0.62), beat("ends", "evidence", 0.69, true), beat("income", "twist", 0.7)]), "gap income share");
  tell(order([beat("gap", "evidence", 0.9), beat("share", "evidence", 0.8), beat("income", "twist", 0.5)]), "gap share income");
  tell(order([beat("ends", "evidence", 0.6, true), beat("income", "twist", 0.7)]), "ends income");
  const head = "The United States, China and Japan account for 58% of the millionaires", gap = "The United States has 4.5 times as many millionaires as China";
  if (headlineSays(head, gap) || keyTakeawayPoints(["Relative to population, Switzerland leads the 33 countries, and the United States is #4", gap], [head]).length !== 2) failures.push("takeaways: two facts about one country read as one");
}
console.log(`Insight check: ${checked} findings across ${rankings.length} public rankings; ${failures.length} errors.`);
if (failures.length) { console.error(failures.slice(0, 50).join("\n")); process.exitCode = 1; }
