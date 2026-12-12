import { editorialProfile } from "./editorial-profiles.ts";
import type { Ranking } from "./types";
import { isCountryList } from "./entity.ts";

const published = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);
const valuesCache = new WeakMap<Ranking, Map<string, number> | null>();

/** Country labels on cities, companies or products are not the measured entities. */
export function countryValues(r: Ranking): Map<string, number> | undefined {
  if (valuesCache.has(r)) return valuesCache.get(r) ?? undefined;
  // National-currency amounts have no common scale, so their order across countries is not a measurement to correlate.
  if (!published(r) || editorialProfile(r).id === "local-currency" || !isCountryList(r) || r.items.length < 20) {
    valuesCache.set(r, null);
    return;
  }
  const values = new Map<string, number>();
  for (const item of r.items) {
    if (!item.country || !Number.isFinite(item.value) || values.has(item.country)) {
      valuesCache.set(r, null);
      return;
    }
    values.set(item.country, item.value);
  }
  valuesCache.set(r, values);
  return values;
}

/** Competition ranks ("13, 13, 15"), as the ranking tables print them (`ranked` in format.ts). Every "#k" a reader sees that is
 *  recounted within a sample comes from here; a rounded midrank would call a shared #13 "#14". */
export const placesOf = (values: number[], order: Ranking["order"] = "desc") => values.map((v) => 1 + values.filter((x) => (order === "asc" ? x < v : x > v)).length);

/** A place held by more than three entries (a full score, a zero) is no place to single one of them out by. */
export const crowded = (places: number[], place: number) => places.filter((p) => p === place).length > 3;

/** For correlations only, never printed: tied values share their average position (13.5). Ranks are recomputed within the paired sample. */
export function midranks(values: number[], order: Ranking["order"]): number[] {
  const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => order === "asc" ? a.value - b.value : b.value - a.value);
  const ranks: number[] = [];
  for (let start = 0; start < sorted.length;) {
    let end = start + 1;
    while (end < sorted.length && sorted[end].value === sorted[start].value) end++;
    for (let i = start; i < end; i++) ranks[sorted[i].index] = (start + 1 + end) / 2;
    start = end;
  }
  return ranks;
}

export function spearman(x: number[], y: number[]): number | undefined {
  if (x.length !== y.length || x.length < 2) return;
  const meanX = x.reduce((a, b) => a + b, 0) / x.length;
  const meanY = y.reduce((a, b) => a + b, 0) / y.length;
  let covariance = 0, varianceX = 0, varianceY = 0;
  for (let i = 0; i < x.length; i++) {
    covariance += (x[i] - meanX) * (y[i] - meanY);
    varianceX += (x[i] - meanX) ** 2;
    varianceY += (y[i] - meanY) ** 2;
  }
  if (!varianceX || !varianceY) return;
  return Math.max(-1, Math.min(1, covariance / Math.sqrt(varianceX * varianceY)));
}

export function compareRankings(a: Ranking, b: Ranking) {
  if (a.id === b.id || a.year !== b.year || a.asOf !== b.asOf) return;
  const left = countryValues(a), right = countryValues(b);
  if (!left || !right) return;
  const codes = [...left.keys()].filter((code) => right.has(code)).sort();
  if (codes.length < 20 || codes.length / left.size < 0.5 || codes.length / right.size < 0.5) return;
  const x = midranks(codes.map((code) => left.get(code)!), a.order);
  const y = midranks(codes.map((code) => right.get(code)!), b.order);
  const rho = spearman(x, y);
  if (rho === undefined) return;
  return { ranking: b, rho, count: codes.length, leftTotal: left.size, rightTotal: right.size, points: codes.map((code, i) => ({ code, x: x[i], y: y[i] })) };
}

/** Compare every eligible published ranking, including weak associations. */
export function rankingCorrelations(r: Ranking, rankings: Ranking[]) {
  if (!countryValues(r)) return [];
  const results = [];
  for (const other of rankings) {
    const result = compareRankings(r, other);
    if (result) results.push(result);
  }
  return results.sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho) || a.ranking.id.localeCompare(b.ranking.id));
}
