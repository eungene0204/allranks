import "server-only";
import { countryInfo } from "./data";
import { formatValue } from "./format";
import { countryValues, crowded, placesOf } from "./ranking-correlations";
import { RANK_PAIRS } from "./rank-pair-list";
import type { Ranking } from "./types";

export { RANK_PAIRS, type RankPair } from "./rank-pair-list";

export type Divergence = {
  other: Ranking;
  question: string;
  /** Set when the two tables cover different periods: this table's period, then the other's. */
  periods?: [string, string];
  count: number;
  /** This ranking's first entries, with their position in both tables (re-ranked within the shared countries). */
  rows: { code: string; name: string; here: number; there: number; value: string; otherValue: string }[];
  /** Countries in the top 20 of either table whose two positions differ most, either way; places shared by more than three are skipped. */
  biggest: { code: string; name: string; here: number; there: number }[];
};

/** The pairs this ranking belongs to, each compared over the countries both tables list for the same period
 * (or for the two stated periods when the pair is marked mixedPeriods). */
export function rankingDivergences(r: Ranking, lookup: (id: string) => Ranking | undefined, show = 15): Divergence[] {
  const out: Divergence[] = [];
  for (const pair of RANK_PAIRS) {
    const otherId = pair.a === r.id ? pair.b : pair.b === r.id ? pair.a : undefined;
    const other = otherId && lookup(otherId);
    if (!other) continue;
    const samePeriod = other.year === r.year && other.asOf === r.asOf;
    if (!samePeriod && !pair.mixedPeriods) continue;
    const left = countryValues(r), right = countryValues(other);
    if (!left || !right) continue;
    const codes = [...left.keys()].filter((code) => right.has(code));
    if (codes.length < 20) continue;
    // Positions recounted inside the shared sample (ties share a place, as in the tables), so a country missing from one table cannot shift the other.
    const here = placesOf(codes.map((c) => left.get(c)!), r.order);
    const there = placesOf(codes.map((c) => right.get(c)!), other.order);
    const name = (code: string) => countryInfo(code)?.name ?? code;
    const all = codes.map((code, i) => ({ code, name: name(code), here: here[i], there: there[i] }));
    const rows = [...all].sort((x, y) => x.here - y.here || x.name.localeCompare(y.name)).slice(0, show)
      .map((x) => ({ ...x, value: formatValue(r, left.get(x.code)!), otherValue: formatValue(other, right.get(x.code)!) }));
    const biggest = all.filter((x) => (x.here <= 20 || x.there <= 20) && !crowded(here, x.here) && !crowded(there, x.there)).sort((x, y) => Math.abs(y.here - y.there) - Math.abs(x.here - x.there) || x.name.localeCompare(y.name)).slice(0, 5);
    const period = (x: Ranking) => x.asOf ?? String(x.year);
    out.push({ other, question: pair.question, periods: samePeriod ? undefined : [period(r), period(other)], count: codes.length, rows, biggest });
  }
  return out;
}
