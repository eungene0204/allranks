import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { cache } from "react";
import { historyStory, positions, type HistoryStory } from "./history-insights.ts";
import type { Ranking } from "./types";
import { hasAnnualSource, snapshotScale, type YearValues } from "./annual-source.ts";
import { rankChangeFit, rankMovesMeaningful } from "./change-fit.ts";

const countryRows = JSON.parse(readFileSync(path.join(process.cwd(), "data/countries.json"), "utf8")) as { code: string; name: string }[];
const countryNames = new Map(countryRows.map((country) => [country.code, country.name]));
export type HistoryPoint = { year: number; value: number; rank: number; count: number };
export type RankingHistory = { points: HistoryPoint[]; source: string; revised: boolean };

function rankInYear(values: Map<string, number>, country: string, order: Ranking["order"]) {
  return positions(values, [...values.keys()], order, (c) => countryNames.get(c) ?? c).get(country)!;
}

export type AnnualSeries = { byYear: YearValues; scale: number; source: string };

const historyFile = (id: string) => path.join(process.env.ALLRANKS_HISTORY_DIR ?? path.join(process.cwd(), "data/history"), `${id}.json.gz`);

export const supportsHistory = (r: Ranking) => hasAnnualSource(r) && existsSync(historyFile(r.id));

/**
 * The stored yearly series (data/history, written by scripts/history.mts), scaled to the ranking's unit. Rendering never
 * calls a publisher: a slow source used to hold the page for the whole timeout.
 */
export async function annualSeries(r: Ranking): Promise<AnnualSeries | null> {
  if (!supportsHistory(r)) return null;
  const stored = JSON.parse(gunzipSync(readFileSync(historyFile(r.id))).toString("utf8")) as { source: string; byYear: Record<string, Record<string, number>> };
  const byYear: YearValues = new Map(Object.entries(stored.byYear).map(([year, values]) => [Number(year), new Map(Object.entries(values))]));
  const snapshotValues = byYear.get(r.year);
  // A snapshot updated past its stored series (or to another unit) shows no history rather than a mismatched one.
  const scale = snapshotValues && snapshotScale(r, snapshotValues);
  return scale === undefined ? null : { byYear, scale, source: stored.source };
}

export async function getRankingHistory(r: Ranking, country: string): Promise<RankingHistory | null> {
  if (!supportsHistory(r) || !r.items.some((item) => item.country === country)) return null;
  const series = await annualSeries(r);
  if (!series) return null;
  const { byYear, scale, source } = series;
  const points = [...byYear].filter(([, values]) => values.size >= 10 && values.has(country))
    .sort(([a], [b]) => a - b).slice(-10)
    .map(([year, values]) => {
      const rawValue = values.get(country)!;
      const rank = rankInYear(values, country, r.order);
      return { year, value: rawValue * scale, rank, count: values.size };
    });
  const saved = r.items.find((item) => item.country === country)!;
  const atSnapshot = points.find((point) => point.year === r.year);
  const revised = !!atSnapshot && Math.abs(atSnapshot.value - saved.value) > Math.max(Math.abs(saved.value) * 0.005, 10 ** -r.decimals);
  return { points, source, revised };
}

/**
 * Movers recount positions among at least 20 listed countries; shorter lists (e.g. a top 10) can never show any. The measure
 * must also suit the question "who moved?" (src/lib/change-fit.ts): growth rates, yes/no codes, projections, areas and
 * heavily tied scores never get the section.
 */
const MOVERS_MIN = 20;
export const supportsMovers = (r: Ranking) => supportsHistory(r) && rankChangeFit(r).ok &&
  new Set(r.items.flatMap((i) => (i.country ? [i.country] : []))).size >= MOVERS_MIN;

export type Mover = { code: string; name: string; from: number; to: number; fromValue: number; toValue: number };
export type RankingMovers = { from: number; to: number; count: number; risers: Mover[]; fallers: Mover[]; source: string };

/**
 * Biggest climbers and fallers between the stored year and `span` years earlier. Only countries in this table with a
 * value in both years are ranked, so a country entering or leaving the source's coverage cannot move anyone else.
 */
export async function getRankingMovers(r: Ranking, span: number): Promise<RankingMovers | null> {
  const series = await annualSeries(r);
  if (!series) return null;
  const { byYear, scale, source } = series;
  const listed = new Set(r.items.flatMap((item) => item.country ? [item.country] : []));
  const now = byYear.get(r.year);
  if (!now) return null;
  // The exact comparison year can be missing or thin in the source; the nearest earlier year with enough shared countries
  // stands in (up to 2 years further back for 1 year, 3 for 5), and the response says which year was used.
  let fromYear = 0, then: Map<string, number> | undefined, codes: string[] = [];
  for (let back = span; back <= span + (span === 1 ? 2 : 3); back++) {
    const candidate = byYear.get(r.year - back);
    const shared = candidate ? [...listed].filter((code) => now.has(code) && candidate.has(code)) : [];
    if (shared.length >= MOVERS_MIN) { fromYear = r.year - back; then = candidate; codes = shared; break; }
  }
  if (!then) return null;
  const [pNow, pThen] = [now, then].map((values) => positions(values, codes, r.order, (c) => countryNames.get(c) ?? c));
  // Positions that reshuffle between the years, or that barely move, have no movers worth showing.
  if (!rankMovesMeaningful(pThen, pNow).ok) return null;
  const all: Mover[] = codes.map((code) => ({ code, name: countryNames.get(code) ?? code, from: pThen.get(code)!, to: pNow.get(code)!,
    fromValue: then.get(code)! * scale, toValue: now.get(code)! * scale }));
  const by = (dir: 1 | -1) => all.filter((m) => dir * (m.from - m.to) > 0)
    .sort((a, b) => dir * ((b.from - b.to) - (a.from - a.to)) || a.to - b.to).slice(0, 5);
  return { from: fromYear, to: r.year, count: codes.length, risers: by(1), fallers: by(-1), source };
}

/**
 * The change-over-time story for a ranking page, or null when there is no comparable stored series. Never throws: an
 * unreadable file only drops the section. Deduplicated per request with React `cache` (lead and Discovery slots).
 */
export const rankingHistoryStory = cache(async (r: Ranking): Promise<HistoryStory | null> => {
  if (!supportsHistory(r)) return null;
  try {
    const series = await annualSeries(r);
    if (!series) return null;
    return historyStory(r, series.byYear, series.scale, (code) => countryNames.get(code) ?? code);
  } catch {
    return null;
  }
});
