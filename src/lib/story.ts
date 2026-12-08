import "server-only";
import { countryInfo } from "./data";
import { formatValue, ranked } from "./format";
import { rankingInsights } from "./insights";
import type { RankedEntry, Ranking } from "./types";
import { isAdditive, topShare } from "./viz";

// The "story" layer of a ranking page: a headline that says what the numbers mean, three takeaways and
// the bars used by share cards and embeds. Like insights.ts, every word is computed from the ranking's own
// rows, so a headline can never claim something the table does not show.

export const ORDINAL_UNIT = /^((world )?rank( position)?|chart position|1=highest performer|average league-table position)$/i;
const NOT_A_QUANTITY = /rank|score|index|rating|performer|celsius|fahrenheit/i;

const times = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString("en-US");
const median = (vs: number[]) => {
  const s = [...vs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function noun(r: Ranking) {
  if (r.entityType === "sector") return "sectors";
  if (r.entityType === "institution") return "institutions";
  if (r.entityType === "language") return "languages";
  if (r.entityType === "port") return "ports";
  if (r.entityType === "bank") return "banks";
  if (r.entityType === "product") return "picks";
  return r.scope || r.multi ? "entries" : "countries and territories";
}

export type Story = {
  /** One-sentence conclusion, e.g. "The top 3 hold 61% of the listed total, led by China". */
  text: string;
  /** Names of the one to three entries the sentence is about: charts colour these and grey out the rest. */
  focus: string[];
};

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

/** The headline and the entries it is about. Every word is computed from the ranking's own rows. */
export function rankingStory(r: Ranking): Story {
  const e = ranked(r);
  const [a, b] = e;
  if (!a || !b) return { text: r.title, focus: a ? [a.name] : [] };
  const z = e[e.length - 1];
  const n = e.length;
  const what = noun(r);
  const fmt = (v: number) => headlineValue(r, v);
  const tied = a.value === b.value;
  const asc = r.order === "asc";
  const story = (text: string, ...focus: string[]): Story => ({ text, focus });
  const quantity = allowsMultiple(r);
  const med = median(e.map((x) => x.value));

  if (r.entityType === "product" || r.entityType === "language" || r.entityType === "port" || ORDINAL_UNIT.test(r.unit)) {
    return story(`${a.name} ${tied ? "shares the top spot" : "is #1"} among ${n} listed ${what}`, a.name);
  }
  if (r.unit === "yes/no (1=yes)") {
    const yes = e.filter((x) => x.value === 1).length;
    return story(`${yes} of ${n} listed ${what} answer “yes”`);
  }
  const negatives = e.filter((x) => x.value < 0).length;
  if (negatives > 0 && negatives < n) {
    return story(`${a.name} is ${asc ? "lowest" : "highest"} at ${fmt(a.value)}, while ${negatives} of ${n} ${what} are below zero`, a.name);
  }
  if (!asc && n >= 5 && isAdditive(r)) {
    const share = Math.round(topShare(r) * 100);
    // Totals read best as shares; a lower bar on long lists, where three entries holding a quarter is already a story.
    if (share >= (n >= 20 ? 25 : 40)) return story(`The top 3 hold ${share}% of the listed total, led by ${a.name}`, ...e.slice(0, 3).map((x) => x.name));
  }
  if (!tied && quantity && a.value > 0 && b.value > 0) {
    const ratio = asc ? b.value / a.value : a.value / b.value;
    if (ratio >= 1.5) return asc
      ? story(`${a.name} is lowest by far: ${b.name}, in second, is ${times(ratio)}× higher`, a.name, b.name)
      : story(`${a.name} leads with ${times(ratio)}× the value of runner-up ${b.name}`, a.name, b.name);
  }
  const sharing = e.filter((x) => x.value === a.value).length;
  if (sharing > 2) return story(`${sharing} of ${n} ${what} share the ${asc ? "lowest" : "top"} value, ${fmt(a.value)}; the median is ${fmt(med)}`);
  const lead = tied ? `${a.name} and ${b.name} share the ${asc ? "lowest" : "top"} value` : `${a.name} ${asc ? "is lowest" : "leads"}`;
  const leaders = tied ? [a.name, b.name] : [a.name];

  // A world region that crowds the top ten far beyond its share of the list.
  if (!r.scope && !r.multi && !r.entityType && n >= 30) {
    const regionOf = (code: string) => countryInfo(code)?.region || "";
    const top = e.slice(0, 10).map((x) => regionOf(x.country));
    const counts = new Map<string, number>();
    for (const g of top) if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    const [region, k] = [...counts].sort((p, q) => q[1] - p[1])[0] ?? ["", 0];
    const expected = (e.filter((x) => regionOf(x.country) === region).length / n) * 10;
    if (region && k >= 6 && k >= 2 * expected) {
      const who = region === "Americas" ? "The Americas hold" : `${region} holds`;
      return story(`${who} ${k === 10 ? "all" : k} of the ${asc ? "10 lowest" : "top 10"} spots; ${lead} at ${fmt(a.value)}`, ...leaders);
    }
  }
  // A leader far from the typical entry, as a multiple of the median.
  if (quantity && a.value > 0 && med > 0) {
    const m = asc ? med / a.value : a.value / med;
    if (m >= 2) return asc
      ? story(`${lead} at ${fmt(a.value)}; the median of ${n} ${what} is ${times(m)}× higher`, ...leaders)
      : story(`${lead} at ${fmt(a.value)}, ${times(m)}× the median of ${n} ${what}`, ...leaders);
  }
  // Percentages, scores and indices: how far the leader sits from the median, when that gap is a large part of the range.
  const gap = Math.abs(a.value - med);
  const range = Math.abs(a.value - z.value);
  if (range > 0 && gap / range >= 0.35) {
    const pts = r.suffix.trim() === "%" ? `${headlineValue({ ...r, suffix: "", prefix: "" }, gap)} points` : headlineValue(r, gap);
    return story(`${lead} at ${fmt(a.value)}, ${pts} ${asc ? "below" : "above"} the median of ${n} ${what}`, ...leaders);
  }
  // A wide spread from first to last.
  if (quantity && a.value > 0 && z.value > 0) {
    const spread = asc ? z.value / a.value : a.value / z.value;
    if (spread >= 5) return story(`A ${times(spread)}× gap separates ${a.name} (${fmt(a.value)}) from ${z.name} (${fmt(z.value)}) across ${n} ${what}`, a.name, z.name);
  }
  return story(`${lead} at ${fmt(a.value)}; the median of ${n} ${what} is ${fmt(med)}`, ...leaders);
}

/** The headline sentence alone (share cards, embeds, captions). */
export const rankingHeadline = (r: Ranking): string => rankingStory(r).text;

/** Up to three plain-language takeaways (the source line is shown separately). */
export function rankingTakeaways(r: Ranking): string[] {
  return rankingInsights(r, countryInfo).filter((line) => !line.startsWith("Source:")).slice(0, 3);
}

/** `hl`: the entry is one the headline names (or #1 when it names none), so it takes the accent and the rest are grey. */
export type StoryBar = Pick<RankedEntry, "rank" | "name" | "flag"> & { formatted: string; pct: number | null; hl: boolean };

/** Top rows with bar lengths, using the same rules as the page table; null when bars would mislead (negative values). */
export function storyBars(r: Ranking, limit: number): StoryBar[] {
  const all = ranked(r);
  const max = Math.max(...all.map((x) => x.value));
  // Editorial orders (songs, products, "rank position") carry no magnitude, so a bar would invent one.
  const ordinal = r.unit !== "Rank" && (ORDINAL_UNIT.test(r.unit) || r.entityType === "product" || r.entityType === "language" || r.entityType === "port");
  const bars = !ordinal && !all.some((x) => x.value < 0) && max > 0 && r.unit !== "yes/no (1=yes)";
  const { focus } = rankingStory(r);
  const hl = focus.length ? focus : all.slice(0, 1).map((x) => x.name);
  return all.slice(0, limit).map((x) => ({
    rank: x.rank, name: x.name, flag: x.flag, formatted: formatValue(r, x.value), hl: hl.includes(x.name),
    pct: !bars ? null : r.unit === "Rank" ? ((all.length + 1 - x.rank) / all.length) * 100 : (x.value / max) * 100,
  }));
}

export const storyPeriod = (r: Ranking) => (r.editionYear && r.editionYear !== r.year ? `${r.editionYear} edition · ${r.asOf ?? r.year} data` : String(r.asOf ?? r.year));

const period = (r: Ranking) => String(r.asOf ?? r.year);

/** Plain-text summary for pasting into chat, docs or social posts: headline, top five, period, source and link. */
export function rankingPlainSummary(r: Ranking, url: string, rows = 5): string {
  const top = ranked(r).slice(0, rows).map((e) => `${e.rank}. ${e.name} — ${formatValue(r, e.value)}`);
  return [
    `${r.title} (${period(r)})`,
    rankingHeadline(r) !== r.title ? rankingHeadline(r) + "." : "",
    ...top,
    `Unit: ${r.unit}. ${r.items.length} listed entries.`,
    `Source: ${r.source.name}${r.source.url ? ` (${r.source.url})` : ""}`,
    `Chart and full table: ${url}`,
  ].filter(Boolean).join("\n");
}

/** A dataset-style citation; the access date is filled in by the browser at copy time. */
export function rankingCitation(r: Ranking, url: string): string {
  return `AllRanks (${new Date(r.updatedAt).getUTCFullYear() || r.year}). ${r.title}, ${period(r)} [Data set]. Compiled from ${r.source.name}. ${url}`;
}
