import "server-only";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { countryInfo } from "./data";
import { applyPolish, type PolishEntry } from "./headline-polish.ts";
import { formatValue, ranked } from "./format";
import { rankingInsights } from "./insights";
import type { RankedEntry, Ranking } from "./types";
import { discoveryInsights, entityNoun, extractInsights, isOrdinal, medianOf, type Insight } from "./insight-engine.ts";

// The "story" layer of a ranking page: a headline that says what the numbers mean, three takeaways and
// the bars used by share cards and embeds. Like insights.ts, every word is computed from the ranking's own
// rows, so a headline can never claim something the table does not show.

export { ORDINAL_UNIT, allowsMultiple, headlineValue, isOrdinal, medianOf } from "./insight-engine.ts";

export type Story = {
  /** One-sentence conclusion, e.g. "The top 3 hold 61% of the listed total, led by China". */
  text: string;
  /** Names of the one to three entries the sentence is about: charts colour these and grey out the rest. */
  focus: string[];
};

const insightCache = new WeakMap<Ranking, Insight[]>();
const POLISH_FILE = path.join(process.cwd(), "data/editorial/headline-polish.json");
let polishCache: Record<string, PolishEntry> | undefined;
const polishes = () => (polishCache ??= existsSync(POLISH_FILE) ? JSON.parse(readFileSync(POLISH_FILE, "utf8")) as Record<string, PolishEntry> : {});
/** Every scored finding for this ranking, best first (src/lib/insight-engine.ts). */
export function rankingInsightList(r: Ranking): Insight[] {
  let list = insightCache.get(r);
  if (!list) {
    list = extractInsights(r, countryInfo);
    // Language-only edits reviewed by scripts/llm-editorial.mts: same numbers and names, applied while the engine text matches.
    const polished = list[0] && applyPolish(list[0].text, polishes()[r.id]);
    if (polished && polished !== list[0].text) list = [{ ...list[0], text: polished }, ...list.slice(1)];
    insightCache.set(r, list);
  }
  return list;
}

/**
 * The entries a graphic paints in the accent: the ones the headline names, or, when it names none ("12 of 50 share the top
 * value"), every entry in first place. A joint #1 paints all of them, never just whichever sorts first. Every surface (hero
 * chart, share card, poster, embed) takes its highlight from here, so they cannot disagree.
 */
export const storyFocus = (r: Ranking, focus: string[]): string[] => (focus.length ? focus : ranked(r).filter((x) => x.rank === 1).map((x) => x.name));

/** The headline and the entries it is about: the highest-scoring finding. */
export function rankingStory(r: Ranking): Story {
  const [best] = rankingInsightList(r);
  return best ? { text: best.text, focus: storyFocus(r, best.focus) } : { text: r.title, focus: storyFocus(r, []) };
}

/** The hook figure: the headline's key number ("4.4×", "61%"), when it has one. */
export const rankingHookFigure = (r: Ranking) => rankingInsightList(r)[0]?.figure;

/** Findings the headline does not already state, for the page's Discovery section. */
export const rankingDiscoveries = (r: Ranking, limit = 3) => discoveryInsights(rankingInsightList(r), limit);

/** The headline sentence alone (share cards, embeds, captions). */
export const rankingHeadline = (r: Ranking): string => rankingStory(r).text;

/** Up to three plain-language takeaways (the source line is shown separately). */
export function rankingTakeaways(r: Ranking): string[] {
  return rankingInsights(r, countryInfo).filter((line) => !line.startsWith("Source:")).slice(0, 3);
}

/** `hl`: the entry is one the headline names (or #1 when it names none), so it takes the accent and the rest are grey. */
export type StoryBar = Pick<RankedEntry, "rank" | "name" | "flag"> & { formatted: string; pct: number | null; hl: boolean };

/** Top rows with bar lengths, using the same rules as the page table; null when bars would mislead (negative values). */
export function storyBars(r: Ranking, limit: number, focusOverride?: string[]): StoryBar[] {
  const all = ranked(r);
  const max = Math.max(...all.map((x) => x.value));
  // Editorial orders (songs, products, "rank position") carry no magnitude, so a bar would invent one.
  // Positions ("Rank", chart position, one row per year) are not amounts: no bars, which would invent a size.
  const bars = !isOrdinal(r) && !all.some((x) => x.value < 0) && max > 0 && r.unit !== "yes/no (1=yes)";
  const hl = storyFocus(r, focusOverride ?? rankingStory(r).focus);
  return all.slice(0, limit).map((x) => ({
    rank: x.rank, name: x.name, flag: x.flag, formatted: formatValue(r, x.value), hl: hl.includes(x.name),
    pct: !bars ? null : (x.value / max) * 100,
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
    `Unit: ${r.unit}. ${r.items.length} listed ${entityNoun(r)}.`,
    `Source: ${r.source.name}${r.source.url ? ` (${r.source.url})` : ""}`,
    `Chart and full table: ${url}`,
  ].filter(Boolean).join("\n");
}

/** A dataset-style citation; the access date is filled in by the browser at copy time. */
export function rankingCitation(r: Ranking, url: string): string {
  return `AllRanks (${new Date(r.updatedAt).getUTCFullYear() || r.year}). ${r.title}, ${period(r)} [Data set]. Compiled from ${r.source.name}. ${url}`;
}
