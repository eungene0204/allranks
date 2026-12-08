import "server-only";
import { countryInfo } from "./data";
import { formatValue } from "./format";
import { countryValues, midranks } from "./ranking-correlations";
import type { Ranking } from "./types";

// Hand-picked pairs where the same countries are measured two ways (a total and a per-person or share figure,
// or two price bases). Showing where the two orders disagree is the point; nothing is combined into a score.

export type RankPair = { a: string; b: string; question: string };

export const RANK_PAIRS: RankPair[] = [
  { a: "gdp-nominal", b: "gdp-per-capita", question: "Total economic size vs output per person" },
  { a: "gdp-ppp", b: "gdp-per-capita-ppp", question: "Total size vs output per person, both at purchasing-power prices" },
  { a: "gdp-nominal", b: "gdp-ppp", question: "Economic size at market exchange rates vs purchasing-power prices" },
  { a: "military-spending-total", b: "military-spending", question: "Military budget in dollars vs as a share of GDP" },
  { a: "elderly-population-count", b: "older-population", question: "Number of people aged 65+ vs their share of the population" },
  { a: "working-age-population", b: "working-age-share", question: "Number of working-age people vs their share of the population" },
];

export type Divergence = {
  other: Ranking;
  question: string;
  count: number;
  /** This ranking's first entries, with their position in both tables (re-ranked within the shared countries). */
  rows: { code: string; name: string; here: number; there: number; value: string; otherValue: string }[];
  /** Countries in the top 20 of either table whose two positions differ most, either way. */
  biggest: { code: string; name: string; here: number; there: number }[];
};

/** The pairs this ranking belongs to, each compared over the countries both tables list for the same period. */
export function rankingDivergences(r: Ranking, lookup: (id: string) => Ranking | undefined, show = 15): Divergence[] {
  const out: Divergence[] = [];
  for (const pair of RANK_PAIRS) {
    const otherId = pair.a === r.id ? pair.b : pair.b === r.id ? pair.a : undefined;
    const other = otherId && lookup(otherId);
    if (!other || other.year !== r.year || other.asOf !== r.asOf) continue;
    const left = countryValues(r), right = countryValues(other);
    if (!left || !right) continue;
    const codes = [...left.keys()].filter((code) => right.has(code));
    if (codes.length < 20) continue;
    // Positions recounted inside the shared sample (ties share an average), so a country missing from one table cannot shift the other.
    const here = midranks(codes.map((c) => left.get(c)!), r.order);
    const there = midranks(codes.map((c) => right.get(c)!), other.order);
    const name = (code: string) => countryInfo(code)?.name ?? code;
    const all = codes.map((code, i) => ({ code, name: name(code), here: Math.round(here[i]), there: Math.round(there[i]) }));
    const rows = [...all].sort((x, y) => x.here - y.here || x.name.localeCompare(y.name)).slice(0, show)
      .map((x) => ({ ...x, value: formatValue(r, left.get(x.code)!), otherValue: formatValue(other, right.get(x.code)!) }));
    const biggest = all.filter((x) => x.here <= 20 || x.there <= 20).sort((x, y) => Math.abs(y.here - y.there) - Math.abs(x.here - x.there) || x.name.localeCompare(y.name)).slice(0, 5);
    out.push({ other, question: pair.question, count: codes.length, rows, biggest });
  }
  return out;
}
