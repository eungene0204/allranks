import "server-only";
import { countryInfo } from "./data";
import { formatValue, ranked } from "./format";
import { rankingInsights } from "./insights";
import type { RankedEntry, Ranking } from "./types";
import { isAdditive, topShare } from "./viz";

// The "story" layer of a ranking page: a headline that says what the numbers mean, three takeaways and
// the bars used by share cards and embeds. Like insights.ts, every word is computed from the ranking's own
// rows, so a headline can never claim something the table does not show.

const ORDINAL_UNIT = /^((world )?rank( position)?|chart position|1=highest performer|average league-table position)$/i;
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

/** A headline that states the main pattern, e.g. "The top 3 hold 61% of the listed total, led by China". */
export function rankingHeadline(r: Ranking): string {
  const e = ranked(r);
  const [a, b] = e;
  if (!a || !b) return r.title;
  const n = e.length;
  const what = noun(r);
  const fmt = (v: number) => formatValue(r, v);
  const tied = a.value === b.value;
  const asc = r.order === "asc";

  if (r.entityType === "product" || r.entityType === "language" || r.entityType === "port" || ORDINAL_UNIT.test(r.unit)) {
    return `${a.name} ${tied ? "shares the top spot" : "is #1"} among ${n} listed ${what}`;
  }
  if (r.unit === "yes/no (1=yes)") {
    const yes = e.filter((x) => x.value === 1).length;
    return `${yes} of ${n} listed ${what} answer “yes”`;
  }
  const negatives = e.filter((x) => x.value < 0).length;
  if (negatives > 0 && negatives < n) {
    return `${a.name} is ${asc ? "lowest" : "highest"} at ${fmt(a.value)}, while ${negatives} of ${n} ${what} are below zero`;
  }
  if (!asc && n >= 5 && isAdditive(r)) {
    const share = Math.round(topShare(r) * 100);
    if (share >= 40) return `The top 3 hold ${share}% of the listed total, led by ${a.name}`;
  }
  if (!tied && !NOT_A_QUANTITY.test(`${r.unit} ${r.title}`) && a.value > 0 && b.value > 0) {
    const ratio = asc ? b.value / a.value : a.value / b.value;
    if (ratio >= 1.5) return asc
      ? `${a.name} is lowest by far: ${b.name}, in second, is ${times(ratio)}× higher`
      : `${a.name} leads with ${times(ratio)}× the value of runner-up ${b.name}`;
  }
  const sharing = e.filter((x) => x.value === a.value).length;
  const lead = sharing > 2 ? `${sharing} of ${n} ${what} share the ${asc ? "lowest" : "top"} value` : tied ? `${a.name} and ${b.name} share the ${asc ? "lowest" : "top"} value` : `${a.name} ${asc ? "is lowest" : "leads"}`;
  if (sharing > 2) return `${lead}, ${fmt(a.value)}; the median is ${fmt(median(e.map((x) => x.value)))}`;
  return `${lead} at ${fmt(a.value)} across ${n} ${what}; the median is ${fmt(median(e.map((x) => x.value)))}`;
}

/** Up to three plain-language takeaways (the source line is shown separately). */
export function rankingTakeaways(r: Ranking): string[] {
  return rankingInsights(r, countryInfo).filter((line) => !line.startsWith("Source:")).slice(0, 3);
}

export type StoryBar = Pick<RankedEntry, "rank" | "name" | "flag"> & { formatted: string; pct: number | null };

/** Top rows with bar lengths, using the same rules as the page table; null when bars would mislead (negative values). */
export function storyBars(r: Ranking, limit: number): StoryBar[] {
  const all = ranked(r);
  const max = Math.max(...all.map((x) => x.value));
  // Editorial orders (songs, products, "rank position") carry no magnitude, so a bar would invent one.
  const ordinal = r.unit !== "Rank" && (ORDINAL_UNIT.test(r.unit) || r.entityType === "product" || r.entityType === "language" || r.entityType === "port");
  const bars = !ordinal && !all.some((x) => x.value < 0) && max > 0 && r.unit !== "yes/no (1=yes)";
  return all.slice(0, limit).map((x) => ({
    rank: x.rank, name: x.name, flag: x.flag, formatted: formatValue(r, x.value),
    pct: !bars ? null : r.unit === "Rank" ? ((all.length + 1 - x.rank) / all.length) * 100 : (x.value / max) * 100,
  }));
}

export const storyPeriod = (r: Ranking) => (r.editionYear && r.editionYear !== r.year ? `${r.editionYear} edition · ${r.asOf ?? r.year} data` : String(r.asOf ?? r.year));
