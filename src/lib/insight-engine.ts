import { editorialProfile } from "./editorial-profiles.ts";
import { ranked } from "./format.ts";
import type { RankedEntry, Ranking } from "./types";
import { isAdditive, topShare } from "./viz.ts";

// The deterministic story engine behind every ranking headline, hook figure and "Discovery" line.
// Three stages, each a pure function of the ranking's own rows (no LLM, no lookups beyond the region of a country code):
//   profileRanking  → the Data Profiler: distribution, concentration, gaps, outliers, ties, what kind of number it is
//   extractInsights → the Insight Extraction Engine: every candidate finding the profile supports, with its metrics
//   score           → the Insight Scoring Engine: importance (kind) + strength (how extreme) — the best one is the headline
// `scripts/insights-check.mts` recomputes every metric from the raw items with separate code, so a sentence can never
// claim a number the table does not show.

export type CountryLookup = (code: string) => { name: string; region: string } | undefined;

export const ORDINAL_UNIT = /^((world )?rank( position)?|chart position|1=highest performer|average league-table position)$/i;
const NOT_A_QUANTITY = /rank|score|index|rating|performer|celsius|fahrenheit/i;
// Ratios between two growth rates, returns or changes ("2.1× the growth of…") read as nonsense, so these never get "N×".
const NO_MULTIPLE = /growth|change|increase|decrease|decline|inflation|interest|yield|return|balance/i;

/** True when "A is N× B" reads sensibly for this ranking's values (totals and rates of a quantity, not scores or growth). */
export const allowsMultiple = (r: Pick<Ranking, "unit" | "title">) =>
  !NOT_A_QUANTITY.test(`${r.unit} ${r.title}`) && !NO_MULTIPLE.test(`${r.unit} ${r.title}`);

/** A value for running text: the ranking's own format, but at most three significant digits after the point ("100%", "$7,961B", "72.7%"). */
export function headlineValue(r: Pick<Ranking, "prefix" | "suffix" | "decimals" | "unit">, v: number): string {
  if (r.unit === "yes/no (1=yes)") return v === 1 ? "Yes" : "No";
  // Raw national-currency or count figures ("214,218,840,298,800") are unreadable in a sentence.
  const big = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"]] as const;
  const scale = !/[a-z]/i.test(r.suffix) ? big.find(([d]) => Math.abs(v) >= d) : undefined;
  if (scale) return `${r.prefix}${headlineValue({ prefix: "", suffix: "", decimals: 2, unit: "" }, v / scale[0])} ${scale[1]}${r.suffix}`;
  const whole = v === 0 ? 1 : Math.floor(Math.log10(Math.abs(v))) + 1;
  let decimals = Math.min(r.decimals, Math.max(0, 3 - whole));
  while (v !== 0 && decimals < 6 && Math.round(Math.abs(v) * 10 ** decimals) === 0) decimals++;
  return r.prefix + v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals }) + r.suffix;
}

/** "3.9" or "12": one decimal below ten, whole numbers above — the precision every multiple in a sentence uses. */
export const times = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString("en-US");

/** Linear-interpolation quantile of an ascending array (the same rule the check script re-implements). */
export function quantile(sorted: number[], p: number): number {
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export function entityNoun(r: Ranking) {
  if (r.entityType === "sector") return "sectors";
  if (r.entityType === "institution") return "institutions";
  if (r.entityType === "language") return "languages";
  if (r.entityType === "port") return "ports";
  if (r.entityType === "bank") return "banks";
  if (r.entityType === "product") return "picks";
  return r.scope || r.multi ? "entries" : "countries and territories";
}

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
  const kind: ValueKind =
    r.entityType === "product" || r.entityType === "language" || r.entityType === "port" || ORDINAL_UNIT.test(r.unit) || ["ordinal", "product-picks", "chart"].includes(profile) && /rank|position/i.test(r.unit) ? "ordinal"
      : r.unit === "yes/no (1=yes)" || profile === "binary" ? "binary"
        : profile === "local-currency" ? "local-currency"
          : allowsMultiple(r) && profile !== "p-value" ? "quantity" : "level";
  const q1 = n ? quantile(sorted, 0.25) : 0, q3 = n ? quantile(sorted, 0.75) : 0, iqr = q3 - q1;
  const mean = n ? sorted.reduce((s, v) => s + v, 0) / n : 0;
  const sd = n ? Math.sqrt(sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / n) : 0;
  const high = q3 + 3 * iqr, low = q1 - 3 * iqr;
  const additive = isAdditive(r);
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
  | "ordinal" | "binary" | "local-currency" | "sign-split" | "concentration" | "leader-gap" | "regional-cluster"
  // Change over time (src/lib/history-insights.ts)
  | "lead-change" | "lead-held" | "climber" | "faller" | "turnover" | "median-trend"
  | "shared-top" | "spread" | "median-multiple" | "country-concentration" | "median-gap" | "outliers" | "near-tie" | "typical";

export type Insight = {
  kind: InsightKind;
  /** One sentence, computed entirely from the rows. */
  text: string;
  /** Entries the sentence is about: charts colour these and grey out the rest. */
  focus: string[];
  /** The number a reader should remember, for the hook ("4.4×", "61%"), with what it compares. */
  figure?: { value: string; caption: string };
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
const possessive = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** Every finding the profile supports, best first. Never empty for a ranking with at least two rows. */
export function extractInsights(r: Ranking, countryOf: CountryLookup = () => undefined, p: DataProfile = profileRanking(r)): Insight[] {
  const e = p.entries;
  const [a, b] = e;
  if (!a) return [];
  const out: Insight[] = [];
  const add = (i: Omit<Insight, "score">) => out.push({ ...i, score: Math.round((i.weight + STRENGTH * clamp(i.strength)) * 1000) / 1000 });
  const regionOf = (code: string) => countryOf(code)?.region || undefined;
  const n = p.n, what = entityNoun(r), asc = p.asc;
  const fmt = (v: number) => headlineValue(r, v);
  if (!b) return [{ kind: "typical", text: r.title, focus: [a.name], metrics: {}, weight: 0, strength: 0, score: 0 }];
  const tied = p.tiedAtTop > 1;

  if (p.kind === "ordinal") {
    add({ kind: "ordinal", text: `${a.name} ${tied ? "shares the top spot" : "is #1"} among ${n} listed ${what}`, focus: [a.name], metrics: { n }, weight: 1, strength: 0 });
    return out;
  }
  if (p.kind === "binary") {
    const yes = p.sorted.filter((v) => v === 1).length;
    add({ kind: "binary", text: `${yes} of ${n} listed ${what} answer “yes”`, focus: [], figure: { value: `${yes} of ${n}`, caption: "answer “yes”" }, metrics: { yes, n }, weight: 1, strength: 0 });
    return out;
  }
  if (p.kind === "local-currency") {
    // Amounts in different currencies have no common scale: say what the list is, never how far apart entries are.
    add({ kind: "local-currency", text: `${n} ${what}, each in its own national currency: the amounts are not comparable across borders`, focus: [], metrics: { n }, weight: 1, strength: 0 });
    return out;
  }

  const quantity = p.kind === "quantity";
  const med = p.median;
  const z = e[n - 1];
  const lead = tied ? `${a.name} and ${b.name} share the ${asc ? "lowest" : "top"} value` : `${a.name} ${asc ? "is lowest" : "leads"}`;
  const leaders = tied ? [a.name, b.name] : [a.name];

  // Values on both sides of zero: the split is the story.
  if (p.negatives > 0 && p.negatives < n) {
    add({ kind: "sign-split", text: `${a.name} is ${asc ? "lowest" : "highest"} at ${fmt(a.value)}, while ${p.negatives} of ${n} ${what} are below zero`,
      focus: [a.name], figure: { value: `${p.negatives} of ${n}`, caption: "below zero" }, metrics: { negatives: p.negatives, n, a: a.value },
      weight: 0.95, strength: (2 * Math.min(p.negatives, n - p.negatives)) / n });
  }
  // Totals: how much of the whole the first three hold.
  if (!asc && n >= 5 && p.top3Share > 0) {
    const share = Math.round(p.top3Share * 100);
    const bar = n >= 20 ? 25 : 40;
    if (share >= bar) add({ kind: "concentration", text: `The top 3 hold ${share}% of the listed total, led by ${a.name}`, focus: e.slice(0, 3).map((x) => x.name),
      figure: { value: `${share}%`, caption: "of the listed total held by the top 3" }, metrics: { share: p.top3Share },
      weight: 0.92, strength: (share - bar) / (100 - bar) });
  }
  // A runaway leader.
  if (!tied && quantity && a.value > 0 && b.value > 0) {
    const ratio = asc ? b.value / a.value : a.value / b.value;
    if (ratio >= 1.5) add({ kind: "leader-gap",
      text: asc ? `${a.name} is lowest by far: ${b.name}, in second, is ${times(ratio)}× higher` : `${a.name} leads with ${times(ratio)}× the value of runner-up ${b.name}`,
      focus: [a.name, b.name], figure: { value: `${times(ratio)}×`, caption: `${a.name} vs. ${b.name}` }, metrics: { ratio, a: a.value, b: b.value },
      weight: 0.85, strength: Math.log(ratio) / Math.log(10) });
    else if (ratio < 1.01 && n >= 5) add({ kind: "near-tie", text: `${a.name} and ${b.name} are separated by less than 1%: ${fmt(a.value)} vs. ${fmt(b.value)}`,
      focus: [a.name, b.name], metrics: { ratio, a: a.value, b: b.value }, weight: 0.5, strength: 1 - (ratio - 1) * 100 });
  }
  // Many entries on the same first value (laws in force, capped scores): the tie is the finding, not whoever sorts first.
  if (p.tiedAtTop > 2) add({ kind: "shared-top", text: `${p.tiedAtTop} of ${n} ${what} share the ${asc ? "lowest" : "top"} value, ${fmt(a.value)}; the median is ${fmt(med)}`,
    focus: [], figure: { value: `${p.tiedAtTop} of ${n}`, caption: `share the ${asc ? "lowest" : "top"} value` }, metrics: { tied: p.tiedAtTop, n, a: a.value, median: med },
    weight: 0.88, strength: 1 - p.tiedAtTop / n });
  // A world region crowding the top ten far beyond its share of the list.
  if (!r.scope && !r.multi && !r.entityType && n >= 30) {
    const top = e.slice(0, 10).map((x) => regionOf(x.country) ?? "");
    const counts = new Map<string, number>();
    for (const g of top) if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    const [region, k] = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] ?? ["", 0];
    const expected = (e.filter((x) => regionOf(x.country) === region).length / n) * 10;
    if (region && k >= 6 && k >= 2 * expected) {
      const who = region === "Americas" ? "The Americas hold" : `${region} holds`;
      add({ kind: "regional-cluster", text: `${who} ${k === 10 ? "all" : k} of the ${asc ? "10 lowest" : "top 10"} spots; ${lead} at ${fmt(a.value)}`,
        focus: leaders, figure: { value: `${k} of 10`, caption: `${asc ? "lowest" : "top"} spots in ${region === "Americas" ? "the Americas" : region}` },
        metrics: { k, expected }, weight: 0.82, strength: (k - 6) / 4 });
    }
  }
  // First vs last: how many times apart the two ends of the list are. Spreads beyond 10× (a near-zero last entry) say more about
  // the bottom than the top, so they are left to the median comparison.
  if (quantity && n >= 5) {
    const hi = asc ? z : a, lo = asc ? a : z;
    const unique = e.filter((x) => x.value === lo.value).length === 1;
    const spread = lo.value > 0 ? hi.value / lo.value : 0;
    if (unique && spread >= 3 && spread <= 10) add({ kind: "spread",
      text: `At ${fmt(hi.value)}, ${hi.name} is ${times(spread)}× ${possessive(lo.name)} ${fmt(lo.value)}, the lowest of ${n} ${what}`,
      focus: [hi.name, lo.name], figure: { value: `${times(spread)}×`, caption: `${hi.name} vs. ${lo.name}` }, metrics: { spread, hi: hi.value, lo: lo.value },
      weight: 0.72, strength: Math.log(spread / 3) / Math.log(10 / 3) });
  }
  // The leader as a multiple of the typical entry — not for totals, where "209× the median country" mostly measures country size.
  if (quantity && !p.additive && a.value > 0 && med > 0) {
    const m = asc ? med / a.value : a.value / med;
    if (m >= 2) add({ kind: "median-multiple",
      text: asc ? `${lead} at ${fmt(a.value)}; the median of ${n} ${what} is ${times(m)}× higher` : `${lead} at ${fmt(a.value)}, ${times(m)}× the median of ${n} ${what}`,
      focus: leaders, figure: { value: `${times(m)}×`, caption: `${a.name} vs. the median` }, metrics: { multiple: m, a: a.value, median: med },
      weight: 0.7, strength: Math.log(m / 2) / Math.log(20) });
  }
  // Lists of things (companies, cities): one country holding a large part of the list.
  if (r.multi && !r.scope && n >= 10) {
    const counts = new Map<string, number>();
    for (const x of e) if (x.country) counts.set(x.country, (counts.get(x.country) ?? 0) + 1);
    const [code, k] = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] ?? ["", 0];
    if (code && k >= 3 && k / n >= 0.25) add({ kind: "country-concentration", text: `${countryOf(code)?.name ?? code} has ${k} of the ${n} entries; ${lead}`,
      focus: e.filter((x) => x.country === code).slice(0, 3).map((x) => x.name), figure: { value: `${k} of ${n}`, caption: `entries in ${countryOf(code)?.name ?? code}` },
      metrics: { k, n }, weight: 0.68, strength: k / n });
  }
  // Scores, percentages and indices (not totals, for the same reason as above): the leader's distance from the median, when that is a large part of the range.
  const gap = Math.abs(a.value - med), range = Math.abs(a.value - z.value);
  if (!p.additive && range > 0 && gap / range >= 0.35) {
    const pts = r.suffix.trim() === "%" ? `${headlineValue({ ...r, suffix: "", prefix: "" }, gap)} points` : headlineValue(r, gap);
    add({ kind: "median-gap", text: `${lead} at ${fmt(a.value)}, ${pts} ${asc ? "below" : "above"} the median of ${n} ${what}`,
      focus: leaders, figure: { value: pts.replace(/ points$/, " pts"), caption: `${asc ? "below" : "above"} the median` }, metrics: { gap, a: a.value, median: med },
      weight: 0.55, strength: (gap / range - 0.35) / 0.65 });
  }
  // Statistical outliers: entries beyond three interquartile ranges from the middle half.
  if (n >= 15) {
    const far = asc ? p.outliersLow : p.outliersHigh;
    if (far.length >= 1 && far.length <= 5) {
      const names = far.map((x) => x.name);
      add({ kind: "outliers",
        text: `${far.length === 1 ? `${names[0]} is an outlier` : `${list(names)} are outliers`}, far ${asc ? "below" : "above"} the middle half of the list (${fmt(p.q1)}–${fmt(p.q3)})`,
        focus: names.slice(0, 3), metrics: { count: far.length, q1: p.q1, q3: p.q3 }, weight: 0.52, strength: far.length / 5 });
    }
  }
  add({ kind: "typical", text: `${lead} at ${fmt(a.value)}; the median of ${n} ${what} is ${fmt(med)}`, focus: leaders, metrics: { a: a.value, median: med }, weight: 0.1, strength: 0 });
  return out.sort((x, y) => y.score - x.score);
}

// Findings that describe the same fact from different angles ("leads with 3× the runner-up" / "4× the median" / "40 points above
// the median" all say "the leader is far ahead"): a page states each fact once.
const FAMILY: Partial<Record<InsightKind, string>> = { "leader-gap": "leader", "median-multiple": "leader", "median-gap": "leader", "near-tie": "leader", typical: "leader" };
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
