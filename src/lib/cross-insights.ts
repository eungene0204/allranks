import type { Ranking } from "./types";
import { classifySemantics, LOW_CONFIDENCE } from "./semantics.ts";
import { relationBetween } from "./recommended-rankings.ts";
import { placesOf, spearman } from "./ranking-correlations.ts";
import { isCountryList } from "./entity.ts";

// Cross-dataset insights: findings that only appear when two rankings are read together. Pure (scripts/insights-check.mts
// re-derives every number). Each finding passes the comparability gates the requirements list before it is scored:
//   · periods at most one year apart, and both shown ·  at least 40 shared countries, covering ≥ 50% of each list
//   · both measures confidently classified, not national-currency, projections or yes/no codes
//   · not two views of one measure (GDP vs GDP per person, two shares of the same thing): those correlate by construction
//   · stable: the association keeps its sign and stays ≥ 0.4 in both halves of the sample (alternate countries)
// Associations are described as associations. Nothing here says one measure causes the other.

export type CountryName = (code: string) => string | undefined;

export type CrossInsight = {
  kind: "association" | "pattern-breaker";
  a: Ranking; b: Ranking;
  text: string;
  /** Spearman's ρ on values (higher with higher = positive), the shared sample, and the two halves' ρ. */
  metrics: { rho: number; n: number; half1: number; half2: number; ra?: number; rb?: number; expected?: number };
  /** Countries named in the sentence (pattern breakers). */
  focus: string[];
  /** Every shared country's [rank on a, rank on b] (1 = highest value), for the rank–rank scatter on the home page. */
  points: [number, number][];
  /** Quadrant counts: above/below the shared median on each measure ("clusters" of countries). */
  quadrants: { highHigh: number; highLow: number; lowHigh: number; lowLow: number };
  periods: [string, string];
  score: number;
};

const GATED = new Set(["local-currency-amount", "projection", "binary-indicator", "rank-order", "unclassified"]);
const period = (r: Ranking) => String(r.asOf ?? r.year);

function countryMap(r: Ranking): Map<string, number> | undefined {
  if (!isCountryList(r) || r.items.length < 40) return;
  const m = new Map<string, number>();
  for (const i of r.items) {
    if (!i.country || !Number.isFinite(i.value) || m.has(i.country)) return;
    m.set(i.country, i.value);
  }
  return m;
}

/** Average ranks, highest value = 1 (direction-free, so "higher goes with higher" is a positive ρ whatever each table sorts by). */
function valueRanks(xs: number[]): number[] {
  const idx = xs.map((v, i) => ({ v, i })).sort((p, q) => q.v - p.v);
  const out: number[] = [];
  for (let s = 0; s < idx.length;) {
    let e = s + 1;
    while (e < idx.length && idx[e].v === idx[s].v) e++;
    for (let k = s; k < e; k++) out[idx[k].i] = (s + 1 + e) / 2;
    s = e;
  }
  return out;
}

// Known definitional overlaps across publishers: the Global Innovation Index uses ICT services exports, and human-capital
// scores use schooling and survival measures.
const OVERLAP: [RegExp, RegExp][] = [
  [/^(?:global-innovation-index|innovation-)/, /ict-service|services-exports|service-exports/],
  [/^human-capital-/, /^(?:innovation-human-capital|life-expectancy|child-mortality)/],
];
const STOP = new Set(["countries", "country", "largest", "highest", "lowest", "most", "least", "world", "ranking", "rankings", "with", "fastest", "share", "total", "the", "of", "in", "by", "and", "per", "to", "for", "on", "at", "as", "or", "best", "top", "biggest", "people", "person", "aged", "over", "rate", "rates", "index", "score", "value", "current", "us", "usd"]);
const subjectWords = (r: Ranking) => new Set((`${r.title} ${r.short ?? ""}`.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []).filter((w) => !STOP.has(w)));
// Most country indicators rise with average income, so an association with income per person is the expected default, not a surprise.
const INCOME_LINKED = (r: Ranking) => { const s = classifySemantics(r); return (s.type === "economic-output" && s.perCapita) || s.type === "income" || /household spending per|consumption expenditure per/i.test(r.title); };

/** How a measure reads in a sentence: its semantic name, else its short label, else its title. */
export const measureLabel = (r: Ranking) => {
  const s = classifySemantics(r);
  if (s.confidence >= LOW_CONFIDENCE && s.measure) return s.measure;
  // "Largest Populations Aged 65 and Over" → "populations aged 65 and over"; acronyms keep their capitals.
  const t = (r.short ?? r.title).replace(/^(?:countries with the most|countries with the|most|largest|highest|lowest|biggest|fastest|top)\s+/i, "").replace(/\s*\(.*?\)\s*/g, " ").trim();
  return t.split(" ").map((w) => (/^[A-Z0-9&]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");
};

// "a higher share of children", "a lower score", but "higher generative AI use", "higher military spending".
const COUNTABLE = /\b(?:score|share|rate|ratio|price|speed)\b/;
const comparative = (word: string, label: string) => `${COUNTABLE.test(label) ? "a " : ""}${word} ${label}`;

/** Every gated, stable pairwise finding among `rankings`, best first. */
export function crossInsights(rankings: Ranking[], name: CountryName, min = 0.6): CrossInsight[] {
  const pool = rankings.flatMap((r) => {
    const s = classifySemantics(r), m = countryMap(r);
    return m && !GATED.has(s.type) && s.confidence >= LOW_CONFIDENCE ? [{ r, m }] : [];
  });
  const out: CrossInsight[] = [];
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
    const { r: a, m: ma } = pool[i], { r: b, m: mb } = pool[j];
    if (Math.abs(a.year - b.year) > 1) continue;
    // Totals (GDP, imports, people over 65) grow with country size, so any association with a total mostly measures size:
    // both sides must be ratios, rates, scores or per-person figures.
    if (!classifySemantics(a).ratio || !classifySemantics(b).ratio) continue;
    if (relationBetween(a, b)?.relation === "per_person_view_of" || relationBetween(b, a)?.relation === "per_person_view_of") continue;
    // Shared subject words ("GDP", "electricity") mean the two lists partly measure the same thing.
    // Parts of one publisher's composite (GII pillars and the GII score) or a known input of a composite: overlap by definition.
    if (a.source.name === b.source.name && [a, b].some((x) => ["composite-score", "index"].includes(classifySemantics(x).type))) continue;
    if (OVERLAP.some(([x, y]) => (x.test(a.id) && y.test(b.id)) || (x.test(b.id) && y.test(a.id)))) continue;
    const wa = subjectWords(a);
    if ([...subjectWords(b)].some((w) => wa.has(w))) continue;
    const codes = [...ma.keys()].filter((c) => mb.has(c)).sort();
    const n = codes.length;
    if (n < 40 || n / ma.size < 0.5 || n / mb.size < 0.5) continue;
    const ra = valueRanks(codes.map((c) => ma.get(c)!)), rb = valueRanks(codes.map((c) => mb.get(c)!));
    const rho = spearman(ra, rb);
    // |ρ| ≥ 0.97: the two lists are near-identical orderings (shared denominators or definitions), not a finding.
    if (rho === undefined || Math.abs(rho) < min || Math.abs(rho) >= 0.97) continue;
    // Stability: the same association in both halves of the sample.
    const half = (k: number) => {
      const keep = codes.map((_, x) => x).filter((x) => x % 2 === k);
      return spearman(valueRanks(keep.map((x) => ma.get(codes[x])!)), valueRanks(keep.map((x) => mb.get(codes[x])!))) ?? 0;
    };
    const half1 = half(0), half2 = half(1);
    if (Math.sign(half1) !== Math.sign(rho) || Math.sign(half2) !== Math.sign(rho) || Math.abs(half1) < 0.4 || Math.abs(half2) < 0.4) continue;
    const mid = (n + 1) / 2;
    const quadrants = { highHigh: 0, highLow: 0, lowHigh: 0, lowLow: 0 };
    codes.forEach((_, x) => {
      const hiA = ra[x] < mid, hiB = rb[x] < mid;
      if (ra[x] === mid || rb[x] === mid) return;
      quadrants[hiA ? (hiB ? "highHigh" : "highLow") : hiB ? "lowHigh" : "lowLow"]++;
    });
    const la = measureLabel(a), lb = measureLabel(b);
    const periods: [string, string] = [period(a), period(b)];
    const points = codes.map((_, x): [number, number] => [ra[x], rb[x]]);
    const differentField = a.category !== b.category ? 1.15 : 1;
    const differentKind = classifySemantics(a).type !== classifySemantics(b).type ? 1.05 : 1;
    const expected = INCOME_LINKED(a) || INCOME_LINKED(b) ? 0.85 : 1;
    const strength = Math.abs(rho);
    const rhoText = rho.toFixed(2);
    out.push({ kind: "association", a, b, metrics: { rho, n, half1, half2 }, focus: [], points, quadrants, periods,
      text: `Countries with ${comparative("higher", la)} tend to have ${comparative(rho > 0 ? "higher" : "lower", lb)} (Spearman’s ρ = ${rhoText} across ${n} countries)`,
      score: Math.round(strength * differentField * differentKind * expected * 1000) / 1000 });
    // The country that most defies a strong pattern: high on one measure, far down the other (among each list's top 20).
    if (strength >= 0.7) {
      let best = -1, gap = 0;
      codes.forEach((_, x) => {
        const expected = rho > 0 ? rb[x] : n + 1 - rb[x];
        const d = Math.abs(ra[x] - expected);
        if ((ra[x] <= 20 || rb[x] <= 20) && d > gap) { gap = d; best = x; }
      });
      if (best >= 0 && gap >= n / 3) {
        const c = codes[best], who = name(c) ?? c;
        // Printed as the tables count them (ties share the first place), not as the averages the correlation uses.
        const placeA = placesOf(codes.map((k) => ma.get(k)!))[best], placeB = placesOf(codes.map((k) => mb.get(k)!))[best];
        const toward = rho > 0 ? placeA : n + 1 - placeA;
        out.push({ kind: "pattern-breaker", a, b, focus: [who], points, quadrants, periods,
          metrics: { rho, n, half1, half2, ra: placeA, rb: placeB, expected: toward },
          text: `${who} breaks the pattern: #${placeA} for ${la} but #${placeB} for ${lb}, where the overall pattern points to about #${toward} (${n} countries; #1 = highest value)`,
          score: Math.round(strength * differentField * expected * 0.95 * 1000) / 1000 });
      }
    }
  }
  return out.sort((x, y) => y.score - x.score || x.a.id.localeCompare(y.a.id));
}

/** A small set for a page: at most one finding per ranking, alternating associations and pattern breakers (or one kind only). */
export function featuredCrossInsights(all: CrossInsight[], limit = 3, only?: CrossInsight["kind"]): CrossInsight[] {
  const used = new Set<string>();
  const picks: CrossInsight[] = [];
  const order = only ? Array<CrossInsight["kind"]>(limit * 2).fill(only) : (["association", "pattern-breaker", "association", "pattern-breaker", "association"] as const);
  for (const kind of order) {
    const x = all.find((i) => i.kind === kind && !used.has(i.a.id) && !used.has(i.b.id));
    if (!x) continue;
    picks.push(x); used.add(x.a.id); used.add(x.b.id);
    if (picks.length === limit) break;
  }
  return picks;
}
