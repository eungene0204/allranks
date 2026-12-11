import "server-only";
import { formatValue, ranked } from "./format";
import type { Ranking } from "./types";
import { columnDay } from "./columns";
import { getTheme, type Theme } from "./themes";

// The home page's story strip: two countries followed across three rankings that are usually read apart (how fast an
// economy grows, how much it produces per person, what a standard item costs there…). Each ranking is one horizontal
// track (#1 on the left) with every listed country as a grey tick; the two followed countries are drawn on every track,
// so the eye reads one country's profile across the measures. The countries are chosen from the data, not by hand:
// the one whose positions differ most between the measures, then the one whose profile is most nearly its mirror image.
// Each measure set belongs to a theme series; the sets rotate by day (the columns' Seoul clock), skipping the theme the
// featured story already tells that day.

type Measure = { id: string; label: string; top: string };
const SETS: { theme: string; kicker: string; measures: Measure[] }[] = [
  { theme: "wealth-and-cost-of-living", kicker: "Growth, income and prices", measures: [
    { id: "gdp-growth", label: "GDP growth", top: "fastest" },
    { id: "gdp-per-capita", label: "GDP per person", top: "richest" },
    { id: "big-mac", label: "Big Mac price", top: "priciest" },
  ] },
  { theme: "aging-and-work", kicker: "Age and work", measures: [
    { id: "older-population", label: "share aged 65+", top: "oldest" },
    { id: "labor-force-participation", label: "labour-force participation", top: "highest" },
    { id: "unemployment", label: "unemployment", top: "highest" },
  ] },
  { theme: "energy-transition", kicker: "Clean power and cars", measures: [
    { id: "renewable-electricity", label: "renewable electricity share", top: "greenest" },
    { id: "electricity-coal-share", label: "coal electricity share", top: "most coal" },
    { id: "ev-market-share", label: "electric share of new cars", top: "highest" },
  ] },
  { theme: "innovation-and-digital", kicker: "Innovation and connectivity", measures: [
    { id: "global-innovation-index", label: "Global Innovation Index", top: "most innovative" },
    { id: "internet-speed-fixed", label: "broadband speed", top: "fastest" },
    { id: "generative-ai-users", label: "generative AI use", top: "highest" },
  ] },
  { theme: "trade-and-globalization", kicker: "Trade and money from abroad", measures: [
    { id: "trade-openness", label: "trade openness", top: "most open" },
    { id: "remittances-gdp", label: "remittances as a share of GDP", top: "most dependent" },
    { id: "external-balance-gdp", label: "trade balance as a share of GDP", top: "largest surplus" },
  ] },
];

export type StripCountry = { code: string; name: string; flag: string };
export type StripTrack = {
  ranking: Ranking; label: string; top: string; count: number;
  /** Every listed country's position as a 0–1 share of the track (0 = #1). */
  ticks: number[];
  /** The followed countries' rank and printed value, in the order of `countries`. */
  marks: { rank: number; value: string; at: number }[];
};
export type StoryStrip = { theme: Theme; kicker: string; headline: string; countries: [StripCountry, StripCountry]; tracks: StripTrack[] };

/** Today's strip: the sets that can be drawn rotate by day, skipping `skipTheme` (the featured story's) when another can. */
export function storyStrip(rankings: Ranking[], skipTheme?: string, day = columnDay()): StoryStrip | undefined {
  const all = SETS.flatMap((set) => strip(rankings, set) ?? []);
  const pool = all.filter((x) => x.theme.id !== skipTheme);
  const list = pool.length ? pool : all;
  if (!list.length) return undefined;
  return list[Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) % list.length];
}

/** Every strip that can be drawn (for checks and the design catalogue). */
export const allStoryStrips = (rankings: Ranking[]) => SETS.flatMap((set) => strip(rankings, set) ?? []);

/** One set's strip, or undefined when a ranking or the theme is missing or fewer than 20 countries are in all three. */
function strip(rankings: Ranking[], set: (typeof SETS)[number]): StoryStrip | undefined {
  const MEASURES = set.measures;
  const theme = getTheme(set.theme);
  if (!theme) return undefined;
  const rs = MEASURES.map((m) => rankings.find((r) => r.id === m.id));
  if (rs.some((r) => !r)) return undefined;
  const rows = rs.map((r) => ranked(r!).filter((e) => e.country));
  const pos = rows.map((list) => new Map(list.map((e) => [e.country, (e.rank - 1) / Math.max(list.length - 1, 1)])));
  const common = [...pos[0].keys()].filter((c) => pos.every((p) => p.has(c))).sort();
  if (common.length < 20) return undefined;
  const profile = (c: string) => pos.map((p) => p.get(c)!);
  const spread = (c: string) => Math.max(...profile(c)) - Math.min(...profile(c));
  const a = common.reduce((best, c) => (spread(c) > spread(best) ? c : best));
  const distance = (c: string) => profile(c).reduce((s, x, i) => s + Math.abs(x - profile(a)[i]), 0);
  const b = common.filter((c) => c !== a).reduce((best, c) => (distance(c) > distance(best) ? c : best));
  const entry = (code: string) => rows[0].find((e) => e.country === code)!;
  const countries: [StripCountry, StripCountry] = [a, b].map((code) => ({ code, name: entry(code).name, flag: entry(code).flag })) as [StripCountry, StripCountry];
  const tracks: StripTrack[] = MEASURES.map((m, i) => {
    const r = rs[i]!, list = rows[i];
    return {
      ranking: r, label: m.label, top: m.top, count: list.length,
      ticks: list.map((e) => (e.rank - 1) / Math.max(list.length - 1, 1)),
      marks: [a, b].map((code) => {
        const e = list.find((x) => x.country === code)!;
        return { rank: e.rank, value: formatValue(r, e.value), at: pos[i].get(code)! };
      }),
    };
  });
  // Headline: the followed country's two most different positions, then whether the second country reverses them.
  const pa = profile(a);
  const hi = pa.indexOf(Math.min(...pa)), lo = pa.indexOf(Math.max(...pa));
  const [t1, t2] = [tracks[hi], tracks[lo]];
  const reverse = t1.marks[1].at > t2.marks[1].at;
  const headline = `${countries[0].name} is #${t1.marks[0].rank} of ${t1.count} for ${t1.label} but #${t2.marks[0].rank} of ${t2.count} for ${t2.label}`
    + (reverse ? `; ${countries[1].name} is the reverse, #${t1.marks[1].rank} and #${t2.marks[1].rank}` : "");
  return { theme, kicker: set.kicker, headline, countries, tracks };
}
