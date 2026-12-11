import { editorialProfile } from "./editorial-profiles.ts";
import { formatInText, parseFormatted, ranked, type NumberFormat } from "./format.ts";
import { rankingEntity } from "./entity.ts";
import type { RankedEntry, Ranking } from "./types";
import { isAdditive, isOrdinal, ORDINAL_UNIT, topShare } from "./viz.ts";
export { isOrdinal, ORDINAL_UNIT };
import { analysisPolicy, classifySemantics, LOW_CONFIDENCE, type SemanticType } from "./semantics.ts";

// The deterministic story engine behind every ranking headline, hook figure and "Discovery" line.
// Three stages, each a pure function of the ranking's own rows (no LLM, no lookups beyond the region of a country code):
//   profileRanking  → the Data Profiler: distribution, concentration, gaps, outliers, ties, what kind of number it is
//   extractInsights → the Insight Extraction Engine: every candidate finding the profile supports, with its metrics
//   score           → the Insight Scoring Engine: importance (kind) + strength (how extreme) — the best one is the headline
// `scripts/insights-check.mts` recomputes every metric from the raw items with separate code, so a sentence can never
// claim a number the table does not show.

export type CountryLookup = (code: string) => { name: string; region: string; independent?: boolean } | undefined;

const NOT_A_QUANTITY = /rank|score|index|rating|performer|celsius|fahrenheit/i;
// Ratios between two growth rates, returns or changes ("2.1× the growth of…") read as nonsense, so these never get "N×".
const NO_MULTIPLE = /growth|change|increase|decrease|decline|inflation|interest|yield|return|balance/i;

/** True when "A is N× B" reads sensibly for this ranking's values (totals and rates of a quantity, not scores or growth). */
export const allowsMultiple = (r: Pick<Ranking, "unit" | "title">) =>
  !NOT_A_QUANTITY.test(`${r.unit} ${r.title}`) && !NO_MULTIPLE.test(`${r.unit} ${r.title}`);

/** A value for running text: the one site formatter (src/lib/format.ts), so a headline prints the digits the table prints. */
export const headlineValue = (r: NumberFormat, v: number): string => formatInText(r, v);

/** "3.9" or "12": one decimal below ten, whole numbers above — the precision every multiple in a sentence uses. */
export const times = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString("en-US");
/** "twice" when the rounded multiple is exactly 2, else "3.8 times". */
const timesWords = (x: number) => (times(x) === "2" ? "twice" : `${times(x)} times`);

/** Linear-interpolation quantile of an ascending array (the same rule the check script re-implements). */
export function quantile(sorted: number[], p: number): number {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/** The median of any values (interpolating between the two middle ones): the one definition the page, the cards and the posters print. */
export const medianOf = (values: number[]): number => (values.length ? quantile([...values].sort((x, y) => x - y), 0.5) : 0);

/** What the rows are, plural ("countries and territories", "athletes", "universities"): src/lib/entity.ts. */
export const entityNoun = (r: Ranking) => rankingEntity(r).many;
/** One row, for "the typical athlete". */
export const singularNoun = (r: Ranking) => rankingEntity(r).one;


/** What kind of number this is — decides which findings are allowed at all (requirement: no misleading arithmetic). */
export type ValueKind =
  | "ordinal"         // editorial order or rank position: no magnitude
  | "binary"          // yes/no codes
  | "local-currency"  // raw amounts in different national currencies: never compared across entries
  | "quantity"        // a real amount or rate of one: multiples are meaningful
  | "level";          // scores, indices, growth rates, temperatures: differences only, never multiples

export type DataProfile = {
  kind: ValueKind;
  n: number;
  entries: RankedEntry[];
  asc: boolean;
  /** Values sorted ascending. */
  sorted: number[];
  min: number; max: number; mean: number; median: number; q1: number; q3: number;
  distinct: number;
  negatives: number; zeros: number;
  /** Summing the values is meaningful (totals, not ratios). */
  additive: boolean;
  /** Share of the listed total held by the top three (additive, non-negative only), 0–1. */
  top3Share: number;
  /** Entries sharing the first position's value. */
  tiedAtTop: number;
  /** Fisher–Pearson sample skewness; positive = long tail of high values. */
  skew: number;
  /** Upper and lower outliers beyond the 3×IQR fences, in ranked order. */
  outliersHigh: RankedEntry[]; outliersLow: RankedEntry[];
};

export function profileRanking(r: Ranking): DataProfile {
  const entries = ranked(r);
  const sorted = entries.map((e) => e.value).sort((a, b) => a - b);
  const n = sorted.length;
  const profile = editorialProfile(r).id;
  const sem = classifySemantics(r);
  const kind: ValueKind =
    isOrdinal(r) || ["ordinal", "product-picks", "chart"].includes(profile) && /rank|position/i.test(r.unit) ? "ordinal"
      : r.unit === "yes/no (1=yes)" || profile === "binary" ? "binary"
        : profile === "local-currency" || sem.type === "local-currency-amount" ? "local-currency"
          // Multiples need both the unit test and the semantic one: a meaningful zero, a quantity (not a score or a change), a confident type.
          : allowsMultiple(r) && profile !== "p-value" && sem.relativeComparison ? "quantity" : "level";
  const q1 = n ? quantile(sorted, 0.25) : 0, q3 = n ? quantile(sorted, 0.75) : 0, iqr = q3 - q1;
  const mean = n ? sorted.reduce((s, v) => s + v, 0) / n : 0;
  const sd = n ? Math.sqrt(sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / n) : 0;
  const high = q3 + 3 * iqr, low = q1 - 3 * iqr;
  // A share of the listed total needs a total that means something: the unit says it sums, and the semantics agree.
  const additive = isAdditive(r) && sem.additive;
  return {
    kind, n, entries, asc: r.order === "asc", sorted,
    min: sorted[0] ?? 0, max: sorted[n - 1] ?? 0, mean, median: n ? quantile(sorted, 0.5) : 0, q1, q3,
    distinct: new Set(sorted).size,
    negatives: sorted.filter((v) => v < 0).length, zeros: sorted.filter((v) => v === 0).length,
    additive, top3Share: additive && !sorted.some((v) => v < 0) ? topShare(r) : 0,
    tiedAtTop: entries.filter((e) => e.value === entries[0]?.value).length,
    skew: sd > 0 ? sorted.reduce((s, v) => s + ((v - mean) / sd) ** 3, 0) / n : 0,
    outliersHigh: iqr > 0 ? entries.filter((e) => e.value > high) : [],
    outliersLow: iqr > 0 ? entries.filter((e) => e.value < low) : [],
  };
}

export type InsightKind =
  | "ordinal" | "binary" | "local-currency" | "sign-split" | "concentration" | "leader-share" | "leader-gap" | "regional-cluster"
  // Change over time (src/lib/history-insights.ts)
  | "lead-change" | "lead-held" | "climber" | "faller" | "turnover" | "median-trend" | "convergence" | "divergence" | "turning-point"
  | "shared-top" | "spread" | "median-multiple" | "country-concentration" | "median-gap" | "outliers" | "near-tie" | "typical"
  | "creator-concentration" | "era-concentration" | "top-cluster" | "movers";

export type Insight = {
  kind: InsightKind;
  /** One sentence, computed entirely from the rows. */
  text: string;
  /** Entries the sentence is about: charts colour these and grey out the rest. */
  focus: string[];
  /** When a sentence names a rise and a drop, which focus entry is which (two colours, src/components/viz/Bump.tsx). */
  tone?: Record<string, "up" | "down">;
  /** The number a reader should remember, for the hook ("4.4×", "61%"), with what it compares. */
  figure?: { value: string; caption: string; label: string };
  /** What the finding means for reading the list ("the other 50 share the remaining 31%"): arithmetic on the same rows only,
   *  never an outside cause or consequence. Shown under the headline as "What it means". */
  implication?: string;
  /** The raw numbers behind the sentence; `scripts/insights-check.mts` recomputes each from the items. */
  metrics: Record<string, number>;
  /** Importance of the kind (0–1): what a reader learns that the table's first row does not already say. */
  weight: number;
  /** How extreme this instance is (0–1). */
  strength: number;
  score: number;
};

// Strength only reorders kinds whose weights are close: an extreme instance can pass the next kind up, never jump the list.
const STRENGTH = 0.12;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

// Country names that take "the" in running text ("the United States leads", not "United States leads").
const THE = /^(?:United States|United Kingdom|Netherlands|Philippines|United Arab Emirates|Czech Republic|Dominican Republic|Central African Republic|Bahamas|Gambia|Maldives|Comoros|Seychelles|Solomon Islands|Marshall Islands|Cayman Islands|Faroe Islands|Democratic Republic of the Congo|Republic of the Congo|Congo|Vatican|Holy See|British Virgin Islands|Turks and Caicos Islands|Northern Mariana Islands|Falkland Islands|Isle of Man)$/;
/** A ranking's own name as a lower-case measure, for sentences the classifier has no measure noun for: "External balance on
 * goods and services (% of GDP)" → "external balance on goods and services", "Runway length" → "runway length". Superlative list
 * names ("Greenest Electricity Grids", "Largest Cities") do not read as a measure and give null. */
export function shortMeasure(r: Ranking): string | null {
  // "WBL: Workplace index" and "Wittgenstein projection: mean years of schooling" name the measure after the colon.
  // Women, Business and the Law titles are "WBL: <pillar>, <topic>, <indicator>": the pillar and topic name the measure.
  const wbl = /^WBL:\s*([^,]+),\s*([^,]+)/.exec(r.title);
  if (wbl) return `WBL ${wbl[1].trim().toLowerCase()} score for ${wbl[2].trim().toLowerCase()}`;
  const raw = (r.short ?? r.title).replace(/^[^:]{1,40}:\s*/, "");
  const t = raw.replace(/\s*\(.*?\)\s*/g, " ").replace(/\b(?:19|20)\d\d(?:[–-]\d\d)?\b/g, " ")
    .replace(/\s+(?:by|in|around|across|of) (?:the )?(?:country|countries|world|state|states|region|regions|province|provinces|city|cities|county|counties|sector|benchmark)\b.*$/i, "")
    .replace(/[,:;].*$/, "").replace(/\s+/g, " ").trim();
  if (!t || t.split(" ").length > 7) return null;
  if (/^(?:most|largest|highest|lowest|biggest|fastest|top|greenest|best|worst|countries|cities|richest|poorest|oldest|youngest|tallest|longest|smallest|happiest|safest|world|global|u\.?s\.? )\b/i.test(t)) return null;
  if (/\b(?:countries|cities|companies|universities|airports|buildings|people|economies|exporters|importers|producers)$/i.test(t)) return null;
  return t.split(" ").map((w) => (/^[A-Z0-9&.]{2,}$|^[A-Z][a-z]*[A-Z]/.test(w) ? w : w.toLowerCase())).join(" ");
}
/** A country name as it reads mid-sentence, whatever the rows are: "the United Kingdom", "Germany". */
export const countryInText = (name: string) => (THE.test(name) ? `the ${name}` : name);
/** A name as it reads mid-sentence: "the United States", "Germany", "MIT". */
export const nameInText = (e: Pick<RankedEntry, "name" | "country">, r: Ranking) =>
  rankingEntity(r).kind === "country" && THE.test(e.name) ? `the ${e.name}` : e.name;
export const possessive = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`);

/**
 * Per-semantic-type affinity: how much a kind of finding matters for this kind of data. A price list is about how far apart
 * prices are; an investment or valuation total is about who holds it; a score is about who stands out from the field.
 * Added to the kind's base weight (bounded so it reorders close calls, it cannot invent importance).
 */
const AFFINITY: Partial<Record<SemanticType, Partial<Record<InsightKind, number>>>> = {
  "product-price": { spread: 0.24, "median-gap": -0.1, "leader-gap": -0.1 },
  "investment-flow": { "leader-share": 0.06, concentration: 0.04 },
  "market-valuation": { "leader-share": 0.06, concentration: 0.04 },
  "economic-output": { "leader-share": 0.04, concentration: 0.03 },
  wealth: { "leader-share": 0.04, concentration: 0.03 },
  production: { "leader-share": 0.04, concentration: 0.03 },
  capacity: { "leader-share": 0.05, concentration: 0.03 },
  count: { "leader-share": 0.03 },
  "composite-score": { "regional-cluster": 0.06, "median-gap": 0.04, outliers: 0.03 },
  index: { "regional-cluster": 0.05, "median-gap": 0.03 },
  proportion: { "regional-cluster": 0.04, outliers: 0.03 },
  "growth-rate": { "sign-split": 0.05, outliers: 0.04 },
  "rate-of-change": { "sign-split": 0.05, outliers: 0.06 },
  "net-balance": { "sign-split": 0.06 },
};

/** "half", "a third"… when a share is within 1.5 points of a plain fraction, else the rounded percentage. Checked by insights-check. */
export function shareWords(x: number): string {
  const plain: [number, string][] = [[0.5, "half"], [1 / 3, "a third"], [2 / 3, "two-thirds"], [0.25, "a quarter"], [0.75, "three-quarters"]];
  const hit = plain.find(([f]) => Math.abs(x - f) <= 0.015);
  return hit ? (Math.abs(x - hit[0]) < 0.005 ? hit[1] : `about ${hit[1]}`) : `${Math.round(x * 100)}%`;
}

/** The artist of a song or album: "Title — Artist" in the name, or the first part of a short "Artist · 2003" detail. */
function creatorOf(x: RankedEntry): string | undefined {
  const dash = /\s—\s(.+?)(?:\s\(\d{4}\))?$/.exec(x.name);
  if (dash) return dash[1].trim();
  const d = x.detail?.split(" · ")[0]?.trim();
  // A name may contain a dot ("Mrs.GREEN APPLE"); a sentence ("Best overall; quiet.") or a year is not a name.
  return d && d.length <= 40 && !/;|\.\s|\.$|:\s|\d{4}|^(?:best|rank|top)\b/i.test(d) ? d : undefined;
}
/** A release year from the name ("… (2003)") or the detail ("Artist · 2003", "2019"). */
function yearOf(x: RankedEntry): number | undefined {
  const m = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(`${x.detail ?? ""} ${x.name}`);
  return m ? Number(m[1]) : undefined;
}

/** Every finding the profile supports, best first. Never empty for a ranking with at least two rows. */
export function extractInsights(r: Ranking, countryOf: CountryLookup = () => undefined, p: DataProfile = profileRanking(r)): Insight[] {
  const e = p.entries;
  const [a, b] = e;
  if (!a) return [];
  const sem = classifySemantics(r);
  const policy = analysisPolicy(sem);
  const out: Insight[] = [];
  const add = (i: Omit<Insight, "score">) => {
    const weight = Math.round((i.weight + (AFFINITY[sem.type]?.[i.kind] ?? 0)) * 1000) / 1000;
    out.push({ ...i, weight, score: Math.round((weight + STRENGTH * clamp(i.strength)) * 1000) / 1000 });
  };
  const regionOf = (code: string) => countryOf(code)?.region || undefined;
  const n = p.n, what = entityNoun(r), asc = p.asc;
  // Headlines run one line (about 70 characters): "countries" stands for "countries and territories", and a long measure name is left to the title.
  const crowd = what === "countries and territories" ? "countries" : what;
  const one = singularNoun(r);
  const fmt = (v: number) => headlineValue(r, v);
  const nm = (x: RankedEntry) => nameInText(x, r);
  const ent = rankingEntity(r);
  // A sentence that opens on a name keeps the name's own case ("claude-fable-5.1 leads", "iPhone"); other openings are capitalised.
  const lowerNames = e.filter((x) => /^[a-z]/.test(x.name)).map((x) => x.name);
  const cap = (t: string) => (lowerNames.some((x) => t.startsWith(x)) ? t : upper(t));
  const where = (code: string) => { const c = countryOf(code)?.name ?? code; return THE.test(c) ? `the ${c}` : c; };
  const from = ent.kind === "person" ? "from" : "in";
  // One country holding a large part of a list of things in countries (universities, athletes, companies).
  const countryCluster = (weight: number) => {
    if (!ent.inCountries || n < 10) return;
    const counts = new Map<string, number>();
    for (const x of e) if (x.country) counts.set(x.country, (counts.get(x.country) ?? 0) + 1);
    const [code, k] = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] ?? ["", 0];
    // Or one country holding most of the top 10 of a longer list ("7 of the top 10 ports are in China").
    const top10 = new Map<string, number>();
    for (const x of e.slice(0, 10)) if (x.country) top10.set(x.country, (top10.get(x.country) ?? 0) + 1);
    const [code10, k10] = [...top10].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] ?? ["", 0];
    if (n >= 20 && k10 >= 5 && k10 / 10 > (k / n) * 1.2 && !(code && k >= 3 && k / n >= 0.5)) {
      const head = e.find((x) => x.country === code10)!;
      add({ kind: "country-concentration",
        text: `${upper(WORDS[k10])} of the top 10 ${what} are ${from} ${where(code10)}${head === a ? `, including #1 ${nm(a)}` : `, led by ${nm(head)} at #${head.rank}`}`,
        focus: [head.name], figure: { value: `${k10} of 10`, caption: `top 10 ${from} ${countryOf(code10)?.name ?? code10}`, label: `top 10 ${from} ${countryOf(code10)?.name ?? code10}` },
        metrics: { k: k10, n: 10 }, weight, strength: k10 / 10 });
      return;
    }
    if (!code || k < 3 || k / n < 0.25) return;
    // A tie for the most entries names both countries, the one with the higher-placed entry first: "4 of the 10 universities
    // are in the United States and 4 in the United Kingdom" (not the UK alone because its code sorts first).
    const tied = [...counts].filter(([, v]) => v === k).map(([c]) => c)
      .sort((x, y) => e.findIndex((z) => z.country === x) - e.findIndex((z) => z.country === y));
    const lead = tied[0];
    const head = e.find((x) => x.country === lead)!;
    const others = tied.length === 2 ? ` and ${k} ${from} ${where(tied[1])}` : tied.length > 2 ? `, as are ${k} each ${from} ${tied.slice(1).map(where).join(" and ")}` : "";
    add({ kind: "country-concentration",
      text: `${k} of the ${n} ${what} are ${from} ${where(lead)}${others}${head === a ? `, including #1 ${nm(a)}` : `, led by ${nm(head)} at #${head.rank}`}`,
      focus: [head.name], figure: { value: `${k} of ${n}`, caption: `${what} ${from} ${countryOf(lead)?.name ?? lead}${tied.length > 1 ? " (tied)" : ""}`, label: `${from} ${countryOf(lead)?.name ?? lead}` },
      metrics: { k, n }, weight, strength: k / n });
  };
  if (!b) return [{ kind: "typical", text: r.title, focus: [a.name], metrics: {}, weight: 0, strength: 0, score: 0 }];
  const tied = p.tiedAtTop > 1;
  // Joint #1: every entry on the first value is the subject (three at most), so a tie paints all of them, never "the one that sorts first".
  const leaders = e.filter((x) => x.value === a.value).slice(0, 3).map((x) => x.name);
  const leadNames = list(e.filter((x) => x.value === a.value).slice(0, 3).map(nm));
  // The measure's name in a sentence, only when the classifier is confident ("private AI investment"); else neutral wording.
  // At low confidence `sem.measure` is only ever an editor's explicit name (semantics OVERRIDES), which is always safe to use.
  const m = sem.measure;
  // Where the classifier has no measure noun, the list's own short name stands in ("nuclear electricity share"), never "values".
  const named = m ?? (sem.confidence >= LOW_CONFIDENCE ? shortMeasure(r) : null);
  const plural = !!m && (sem.type === "count" || sem.type === "population") && /s$/.test(m) && m !== "population";
  const countable = sem.type === "count" || sem.type === "population";

  // A world region crowding the top ten far beyond its share of the list (countries, or things in countries).
  const regionCluster = (weight: number) => {
    if (!(ent.kind === "country" || ent.inCountries) || n < 30) return;
    const ordinal = p.kind === "ordinal";
    const top = e.slice(0, 10).map((x) => regionOf(x.country) ?? "");
    const counts = new Map<string, number>();
    for (const g of top) if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    const [region, k] = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] ?? ["", 0];
    const expected = (e.filter((x) => regionOf(x.country) === region).length / n) * 10;
    if (!region || k < 6 || k < 2 * expected) return;
    const place = region === "Americas" ? "the Americas" : region;
    const top10 = e.slice(0, 10);
    const who = ent.kind !== "country" ? what : top10.every((x) => countryOf(x.country)?.independent !== false) ? "countries" : what;
    // "the top 10" / "the 10 lowest": the measure is in the title and the chart, so the sentence stays one line.
    const which = !ordinal && asc ? `the 10 lowest ${who}` : `the top 10 ${who}`;
    const value = (x: RankedEntry) => (ordinal ? "" : ` (${fmt(x.value)})`);
    const leader = regionOf(a.country) === region ? `, led by ${nm(a)}${value(a)}` : `; ${nm(a)} is #1${ordinal ? "" : ` at ${fmt(a.value)}`}`;
    const outside = e.find((x) => regionOf(x.country) !== region && regionOf(x.country));
    add({ kind: "regional-cluster", implication: outside && regionOf(a.country) === region ? `Outside ${place}, the ${ordinal ? "first" : asc ? "lowest" : "highest"} is ${nm(outside)} at #${outside.rank}${value(outside)}` : undefined,
      text: k === 10 ? `${cap(which)} are all in ${place}${leader}` : `${cap(WORDS[k])} of ${which} are in ${place}${leader}`,
      focus: leaders, figure: { value: `${k} of 10`, caption: `${ordinal ? "top 10" : asc ? "lowest values" : "highest values"} in ${place}`, label: `top 10 in ${place}` },
      metrics: { k, expected }, weight, strength: (k - 6) / 4 });
  };

  if (p.kind === "ordinal") {
    // No magnitudes to compare: the findings are about who and when — one country, one artist or one decade holding much of the
    // list. Only when none holds does the headline fall back to naming #1.
    regionCluster(0.74);
    countryCluster(0.7);
    if (ent.kind === "title") {
      const creators = new Map<string, RankedEntry[]>();
      for (const x of e) { const c = creatorOf(x); if (c) creators.set(c, [...(creators.get(c) ?? []), x]); }
      const [who, xs] = [...creators].sort((p1, p2) => p2[1].length - p1[1].length || p1[1][0].rank - p2[1][0].rank)[0] ?? ["", []];
      if (who && xs.length >= Math.max(2, Math.ceil(n * 0.02)) && creators.size > 1 && xs.length / n >= (n <= 20 ? 0.2 : 0.02))
        add({ kind: "creator-concentration", text: `${who} has ${xs.length} of the ${n} ${what}${xs[0] === a ? `, including #1 ${a.name}` : `, the most of any artist; the highest is ${xs[0].name} at #${xs[0].rank}`}`,
          focus: [xs[0].name], figure: { value: `${xs.length} of ${n}`, caption: `${what} by ${who}`, label: `by ${who}` }, metrics: { k: xs.length, n }, weight: 0.68, strength: xs.length / n });
      const decades = new Map<number, number>();
      for (const x of e) { const y = yearOf(x); if (y) decades.set(Math.floor(y / 10) * 10, (decades.get(Math.floor(y / 10) * 10) ?? 0) + 1); }
      const dated = [...decades.values()].reduce((s1, v) => s1 + v, 0);
      const [dec, k] = [...decades].sort((p1, p2) => p2[1] - p1[1])[0] ?? [0, 0];
      if (n >= 20 && dated >= 0.9 * n && decades.size > 1 && k / n >= 0.4)
        add({ kind: "era-concentration", text: `${upper(shareWords(k / n))} of the ${n} ${what} are from the ${dec}s; #1, ${a.name}, is from ${yearOf(a)}`,
          focus: [a.name], figure: { value: `${Math.round((k / n) * 100)}%`, caption: `of the ${what} from the ${dec}s`, label: `from the ${dec}s` }, metrics: { k, n, share: k / n }, weight: 0.6, strength: k / n });
    }
    add({ kind: "ordinal", text: `${cap(tied ? leadNames : nm(a))} ${tied ? "share first place" : "tops this list"} of ${n} ${what}`, focus: leaders, metrics: { n }, weight: 0.1, strength: 0 });
    return out.sort((x, y) => y.score - x.score);
  }
  if (p.kind === "binary") {
    const yes = p.sorted.filter((v) => v === 1).length;
    add({ kind: "binary", text: `${yes} of ${n} listed ${crowd} answer “yes”`, focus: [], figure: { value: `${yes} of ${n}`, caption: "answer “yes”", label: "say yes" }, metrics: { yes, n }, weight: 1, strength: 0 });
    return out;
  }
  if (p.kind === "local-currency") {
    // Amounts in different currencies have no common scale: say what the list is, never how far apart entries are.
    add({ kind: "local-currency", text: `${n} ${crowd} report in national currencies, so the amounts are not comparable`, focus: [], metrics: { n }, weight: 1, strength: 0 });
    return out;
  }

  const quantity = p.kind === "quantity";
  const med = p.median;
  const z = e[n - 1];
  // "Top" is a value judgement only when the measure says higher is better; otherwise the list just has a highest value.
  const leadClause = tied ? `${p.tiedAtTop > 3 ? `${p.tiedAtTop} ${what}` : cap(leadNames)} share the ${asc ? "lowest" : "highest"} ${named ?? "value"}, ${fmt(a.value)}` : `${cap(nm(a))} is ${asc ? "lowest" : "highest"} at ${fmt(a.value)}`;
  const scoreLike = sem.type === "composite-score" || sem.type === "index";

  // Values on both sides of zero: the split is the story.
  if (p.negatives > 0 && p.negatives < n) {
    const short = (t: string | null) => (t && t.length <= 26 ? t : null);
    const neg = short(m) && !scoreLike ? `recorded negative ${m}` : "are below zero";
    add({ kind: "sign-split", text: `${p.negatives} of ${n} ${crowd} ${neg}; ${nm(a)} is ${asc ? "lowest" : "highest"} at ${fmt(a.value)}`,
      focus: [a.name], figure: { value: `${p.negatives} of ${n}`, caption: "below zero", label: "below zero" }, metrics: { negatives: p.negatives, n, a: a.value },
      weight: 0.95, strength: (2 * Math.min(p.negatives, n - p.negatives)) / n });
  }
  // Totals: who holds the whole. One entry holding a third or more is its own story ("the U.S. accounts for half of…").
  const of = m ? (countable ? `of the ${m} counted in this ranking` : `of recorded ${m}`) : "of the total";
  if (!asc && n >= 5 && p.top3Share > 0 && policy.shareOfTotal) {
    const total = p.sorted.reduce((s, v) => s + Math.max(0, v), 0);
    const lead = total > 0 && !tied ? a.value / total : 0;
    if (lead >= 0.3) add({ kind: "leader-share", text: `${cap(nm(a))} accounts for ${shareWords(lead)} ${of}`, focus: [a.name],
      implication: lead > 0.5 ? `${cap(nm(a))} alone holds more than the other ${n - 1} ${what} combined, so the recorded total moves more with it than with all the rest` : undefined,
      figure: { value: `${Math.round(lead * 100)}%`, caption: `of the total, held by ${nm(a)}`, label: "of the total" }, metrics: { share: lead },
      weight: 0.9, strength: (lead - 0.3) / 0.4 });
    const share = Math.round(p.top3Share * 100);
    const bar = n >= 20 ? 25 : 40;
    if (share >= bar) {
      const top = e.slice(0, 3);
      const names = list(top.map(nm));
      const allCountries = ent.kind === "country";
      const who = names.length <= 44 ? cap(names) : allCountries ? "Three countries" : "The top three";
      add({ kind: "concentration", text: `${who} account for ${share}% ${of}`, focus: top.map((x) => x.name),
        implication: `The other ${n - 3} ${what} share the remaining ${100 - share}%`,
        figure: { value: `${share}%`, caption: "of the total is in the top three", label: "held by top 3" }, metrics: { share: p.top3Share },
        weight: 0.92, strength: (share - bar) / (100 - bar) });
    }
  }
  // A runaway leader.
  if (!tied && quantity && policy.multiples && a.value > 0 && b.value > 0) {
    const ratio = asc ? b.value / a.value : a.value / b.value;
    const x = times(ratio), xt = timesWords(ratio);
    if (ratio >= 1.5) add({ kind: "leader-gap",
      text: asc ? `${cap(nm(a))} is lowest by a wide margin: second-placed ${nm(b)} is ${xt} as high`
        : sem.priced ? `${sem.priced} costs ${xt} as much in ${nm(a)} as in ${nm(b)}, the next most expensive`
          : plural ? `${cap(nm(a))} has ${xt} as many ${m} as ${nm(b)}, the next on the list`
            : m ? `${cap(possessive(nm(a)))} ${m} is ${xt} ${possessive(nm(b))}, the next largest`
              : `${cap(nm(a))} (${fmt(a.value)}) is ${xt} ${nm(b)} (${fmt(b.value)}), the runner-up`,
      focus: [a.name, b.name], figure: { value: `${x}×`, caption: `${a.name} vs. ${b.name}`, label: asc ? "#2 vs. #1" : "#1 vs. #2" }, metrics: { ratio, a: a.value, b: b.value },
      weight: 0.85, strength: Math.log(ratio) / Math.log(10) });
    else if (ratio < 1.01 && n >= 5) add({ kind: "near-tie", text: `Less than 1% separates ${nm(a)} (${fmt(a.value)}) from ${nm(b)} (${fmt(b.value)}) at the top`,
      focus: [a.name, b.name], metrics: { ratio, a: a.value, b: b.value }, weight: 0.5, strength: 1 - (ratio - 1) * 100 });
  }
  // Many entries on the same first value (laws in force, capped scores): the tie is the finding, not whoever sorts first.
  // The sentence must say what the shared value is: "3 of 90 countries share the highest value, 100%" names neither.
  const tiedNames = e.filter((x) => x.value === a.value).map(nm);
  const tiedWho = tiedNames.length <= 3 ? `${p.tiedAtTop} of ${n} ${crowd}, ${list(tiedNames)},` : `${p.tiedAtTop} of ${n} ${crowd}`;
  const tiedFor = `tie for the ${asc ? "lowest" : "highest"}`;
  if (p.tiedAtTop > 2) add({ kind: "shared-top", text: named
      ? `${tiedWho} ${tiedFor} ${named}, at ${fmt(a.value)}`
      : `${tiedWho} tie for first place, all at ${fmt(a.value)}`,
    focus: tiedNames.length <= 3 ? leaders : [], figure: { value: `${p.tiedAtTop} of ${n}`, caption: `share the ${asc ? "lowest" : "highest"} value`, label: "tied for #1" }, metrics: { tied: p.tiedAtTop, n, a: a.value, median: med },
    weight: 0.88, strength: 1 - p.tiedAtTop / n });
  // A world region crowding the top ten far beyond its share of the list.
  if (policy.regional) regionCluster(0.88);
  // First vs last: how many times apart the two ends of the list are. Prices are compared end to end (that is the question a
  // price list answers); for other quantities spreads beyond 10× (a near-zero last entry) say more about the bottom than the top.
  if (quantity && policy.multiples && n >= 5) {
    const hi = asc ? z : a, lo = asc ? a : z;
    const unique = e.filter((x) => x.value === lo.value).length === 1;
    const spread = lo.value > 0 ? hi.value / lo.value : 0;
    const max = sem.type === "product-price" ? 25 : 10;
    const x = times(spread), xt = timesWords(spread);
    if (unique && spread >= 3 && spread <= max) add({ kind: "spread",
      text: sem.priced ? `${sem.priced} costs ${xt} as much in ${nm(hi)} as in ${nm(lo)}`
        : plural ? `${cap(nm(hi))} has ${xt} as many ${m} as ${nm(lo)}, the lowest of ${n} ${what}`
          : m ? `${cap(m)} in ${nm(hi)} is ${xt} that in ${nm(lo)}, the lowest of ${n} ${what}`
            : `${cap(nm(hi))} (${fmt(hi.value)}) is ${xt} ${nm(lo)} (${fmt(lo.value)}), the lowest`,
      focus: [hi.name, lo.name], figure: { value: `${x}×`, caption: `${hi.name} vs. ${lo.name}`, label: "highest vs. lowest" }, metrics: { spread, hi: hi.value, lo: lo.value },
      weight: 0.72, strength: Math.log(spread / 3) / Math.log(max / 3) });
  }
  // The leader as a multiple of the typical entry — not for totals, where "209× the median country" mostly measures country size.
  if (quantity && policy.multiples && !p.additive && a.value > 0 && med > 0) {
    const mult = asc ? med / a.value : a.value / med;
    const x = times(mult), xt = timesWords(mult);
    // Last resort: a multiple of the median says little beyond "the leader is big". From 50× it only measures a long tail of tiny entries.
    if (mult >= 2 && mult < 50) add({ kind: "median-multiple",
      text: asc ? `${leadClause}; the typical ${one} is ${xt} as high (median ${fmt(med)})`
        : m ? `${cap(possessive(nm(a)))} ${m}, ${fmt(a.value)}, is ${xt} the median (${fmt(med)})`
          : `${cap(nm(a))} (${fmt(a.value)}) is ${xt} the median (${fmt(med)})`,
      focus: leaders, figure: { value: `${x}×`, caption: `${a.name} vs. the median`, label: asc ? "median vs. #1" : "#1 vs. median" }, metrics: { multiple: mult, a: a.value, median: med },
      weight: 0.2, strength: Math.log(mult / 2) / Math.log(25) });
  }
  // Lists of things (companies, cities, athletes): one country holding a large part of the list.
  countryCluster(0.8);
  // Scores, percentages and indices (not totals, for the same reason as above): the leader's distance from the median, when that is a large part of the range.
  const gap = Math.abs(a.value - med), range = Math.abs(a.value - z.value);
  if (policy.medianComparison && !p.additive && range > 0 && gap / range >= 0.35) {
    const pts = r.suffix.trim() === "%" ? `${headlineValue({ ...r, suffix: "", prefix: "" }, gap)} percentage points`
      : scoreLike && !r.prefix && !r.suffix.trim() ? `${headlineValue(r, gap)} points` : headlineValue(r, gap);
    const side = asc ? "below" : "above";
    const text = scoreLike && !asc
      ? `${tied ? `${p.tiedAtTop > 3 ? `${p.tiedAtTop} ${what}` : cap(leadNames)} score` : `${cap(nm(a))} scores`} ${fmt(a.value)}, ${pts} clear of the typical ${one}`
      : `${leadClause}, ${pts} ${side} the typical ${one}`;
    add({ kind: "median-gap", text,
      focus: leaders, figure: { value: pts.replace(/ (?:percentage )?points$/, " pts"), caption: `${side} the median`, label: `#1 ${side} median` }, metrics: { gap, a: a.value, median: med },
      weight: 0.55, strength: (gap / range - 0.35) / 0.65 });
  }
  // Statistical outliers: entries beyond three interquartile ranges from the middle half.
  if (n >= 15) {
    const far = asc ? p.outliersLow : p.outliersHigh;
    if (far.length >= 1 && far.length <= 5) {
      // Name at most three (the ones the chart colours); more are counted.
      const shown = far.length <= 3 ? far : far.slice(0, 2);
      const names = [...shown.map(nm), ...(far.length > 3 ? [`${far.length - 2} others`] : [])];
      add({ kind: "outliers",
        text: `${cap(list(names))} ${far.length === 1 ? "stands" : "stand"} far ${asc ? "below" : "above"} the rest (middle half: ${fmt(p.q1)} to ${fmt(p.q3)})`,
        focus: shown.map((x) => x.name), figure: { value: `${far.length} of ${n}`, caption: `far ${asc ? "below" : "above"} the rest`, label: `far ${asc ? "below" : "above"} the rest` }, metrics: { count: far.length, q1: p.q1, q3: p.q3 }, weight: 0.52, strength: far.length / 5 });
    }
  }
  // A photo finish among scores and levels: the first three within a sliver of the full range.
  if (!quantity && n >= 8 && !tied) {
    // The gap is taken between the printed values, so a reader subtracting them gets the number in the sentence.
    const c = e[2], gap3 = Math.abs(parseFormatted(fmt(a.value)) - parseFormatted(fmt(c.value))), range = Math.abs(a.value - z.value);
    if (range > 0 && gap3 > 0 && gap3 / range <= 0.05 && e[3]?.value !== c.value) {
      // Printed at the values' own precision: "85.7 … 85.1" gives "0.6 points", never "0.60".
      const places = (/\.(\d+)/.exec(fmt(a.value).replace(/,/g, ""))?.[1].length ?? 0);
      const num = gap3.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
      const pts = r.suffix.trim() === "%" ? `${num} percentage points` : scoreLike || /score|point/i.test(r.unit) ? `${num} points` : `${r.prefix}${num}${r.suffix}`;
      add({ kind: "top-cluster", text: `The top three are within ${pts}: ${nm(a)} (${fmt(a.value)}), ${nm(b)} (${fmt(b.value)}) and ${nm(c)} (${fmt(c.value)})`,
        focus: [a.name, b.name, c.name], figure: { value: pts.replace(/ (?:percentage )?points$/, " pts"), caption: "between #1 and #3", label: "#1 to #3" },
        metrics: { gap: gap3, a: a.value, c: c.value }, weight: 0.6, strength: 1 - gap3 / range / 0.05 });
    }
  }
  add({ kind: "typical", text: `${leadClause}; the typical ${one} records ${fmt(med)}`, focus: leaders, metrics: { a: a.value, median: med }, weight: 0.1, strength: 0 });
  return out.sort((x, y) => y.score - x.score);
}

// Findings that describe the same fact from different angles ("leads with 3× the runner-up" / "4× the median" / "40 points above
// the median" all say "the leader is far ahead"): a page states each fact once.
const FAMILY: Partial<Record<InsightKind, string>> = { "leader-share": "share", concentration: "share", "leader-gap": "leader", "median-multiple": "leader", "median-gap": "leader", "near-tie": "leader", typical: "leader", "top-cluster": "leader", ordinal: "leader" };
const family = (k: InsightKind) => FAMILY[k] ?? k;

/** Findings for the "Discovery" section: the ones the headline does not already say, one per fact, at most `limit`. */
export function discoveryInsights(all: Insight[], limit = 3): Insight[] {
  const [head, ...rest] = all;
  if (!head) return [];
  const seen = new Set([family(head.kind)]);
  const picks: Insight[] = [];
  for (const i of rest) {
    if (seen.has(family(i.kind)) || i.score < 0.5) continue;
    picks.push(i);
    seen.add(family(i.kind));
    if (picks.length === limit) break;
  }
  return picks;
}
