import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cache } from "react";
import { historyStory, type HistoryStory } from "./history-insights.ts";
import type { Ranking } from "./types";
import { parseCsv } from "../../scripts/lib/csv.mts";
import { isCountryList } from "./entity.ts";
import { misrecorded } from "./source-errors.ts";
import { rankChangeFit, rankMovesMeaningful } from "./change-fit.ts";

type WorldBankRow = { countryiso3code: string; date: string; value: number | null };
const countryRows = JSON.parse(readFileSync(path.join(process.cwd(), "data/countries.json"), "utf8")) as { code: string; code3: string; name: string }[];
const countryCodes = new Map(countryRows.map((country) => [country.code3, country.code]));
const countryNames = new Map(countryRows.map((country) => [country.code, country.name]));
export type HistoryPoint = { year: number; value: number; rank: number; count: number };
export type RankingHistory = { points: HistoryPoint[]; source: string; revised: boolean };

export function supportsHistory(r: Ranking) {
  if (!isCountryList(r) || !r.source.url) return false;
  const url = new URL(r.source.url);
  return (url.hostname === "data.worldbank.org" && /^\/indicator\/[A-Za-z0-9.]+$/.test(url.pathname)) ||
    (url.hostname === "ourworldindata.org" && /^\/grapher\/[A-Za-z0-9-]+$/.test(url.pathname));
}

/** Infer the registry's unit multiplier against the saved snapshot; refuse ambiguous conversions. */
function snapshotScale(r: Ranking, values: Map<string, number>) {
  const matches = r.items.filter((item) => item.country && item.value !== 0 && values.has(item.country));
  if (matches.length < 3) return undefined;
  const candidates = [1e-12, 1e-9, 1e-6, 1e-3, 1, 100];
  const scored = candidates.map((scale) => {
    const errors = matches.map((item) => Math.abs(item.value - values.get(item.country!)! * scale) / Math.max(Math.abs(item.value), 1e-9)).sort((a, b) => a - b);
    return { scale, error: errors[Math.floor(errors.length / 2)] };
  }).sort((a, b) => a.error - b.error);
  return scored[0].error <= 0.15 ? scored[0].scale : undefined;
}

function rankInYear(values: Map<string, number>, country: string, order: Ranking["order"]) {
  const sorted = [...values].sort(([a, av], [b, bv]) =>
    (order === "asc" ? av - bv : bv - av) || (countryNames.get(a) ?? a).localeCompare(countryNames.get(b) ?? b));
  return sorted.findIndex(([code]) => code === country) + 1;
}

/** Every year's country values from the ranking's own source, scaled to the stored unit; null when they cannot be matched. */
export type AnnualSeries = { byYear: Map<number, Map<string, number>>; scale: number; source: string };

export async function annualSeries(r: Ranking): Promise<AnnualSeries | null> {
  if (!supportsHistory(r)) return null;
  if (new URL(r.source.url!).hostname === "ourworldindata.org") return owidSeries(r);
  const indicator = new URL(r.source.url!).pathname.split("/").at(-1)!;
  const currentYear = new Date().getFullYear();
  const firstYear = Math.max(1960, Math.min(r.year - 9, currentYear - 9));
  const url = `https://api.worldbank.org/v2/country/all/indicator/${encodeURIComponent(indicator)}?format=json&per_page=20000&date=${firstYear}:${currentYear}`;
  const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`World Bank returned HTTP ${response.status}`);
  const [meta, raw] = await response.json() as [{ pages: number }, WorldBankRow[] | null];
  if (!raw || meta.pages > 1) return null;

  const byYear = new Map<number, Map<string, number>>();
  for (const row of raw) {
    const code = countryCodes.get(row.countryiso3code);
    const year = Number(row.date);
    if (!code || row.value === null || !Number.isFinite(row.value) || !Number.isInteger(year) || misrecorded(indicator, code, row.value)) continue;
    const values = byYear.get(year) ?? new Map<string, number>();
    values.set(code, row.value);
    byYear.set(year, values);
  }
  const snapshotValues = byYear.get(r.year);
  if (!snapshotValues) return null;
  const scale = snapshotScale(r, snapshotValues);
  if (scale === undefined) return null;
  return { byYear, scale, source: url };
}

async function owidSeries(r: Ranking): Promise<AnnualSeries | null> {
  const url = new URL(r.source.url!);
  url.pathname += ".csv";
  url.searchParams.set("useColumnShortNames", "true");
  const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Our World in Data returned HTTP ${response.status}`);
  const csv = await response.text();
  if (csv.length > 25_000_000) return null;
  const rows = parseCsv(csv);
  if (!rows.length || !rows[0].year) return null;
  const fields = Object.keys(rows[0]).filter((key) => !["entity", "code", "year", "day"].includes(key));
  for (const field of fields) {
    const byYear = new Map<number, Map<string, number>>();
    for (const row of rows) {
      const code = countryCodes.get(row.code);
      const year = Number(row.year);
      const value = Number(row[field]);
      if (!code || (r.id === "ai-publications-per-capita" && code === "VA") || !/^\d{4}$/.test(row.year) || row[field] === "" || !Number.isFinite(value)) continue;
      const values = byYear.get(year) ?? new Map<string, number>();
      values.set(code, value);
      byYear.set(year, values);
    }
    const snapshotValues = byYear.get(r.year);
    const scale = snapshotValues && snapshotScale(r, snapshotValues);
    if (scale === undefined) continue;
    return { byYear, scale, source: url.toString() };
  }
  return null;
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
  const positions = (values: Map<string, number>) => {
    const sorted = [...codes].sort((a, b) => (r.order === "asc" ? values.get(a)! - values.get(b)! : values.get(b)! - values.get(a)!) ||
      (countryNames.get(a) ?? a).localeCompare(countryNames.get(b) ?? b));
    return new Map(sorted.map((code, i) => [code, i + 1]));
  };
  const [pNow, pThen] = [positions(now), positions(then)];
  // Positions that reshuffle between the years, or that barely move, have no movers worth showing.
  if (!rankMovesMeaningful(pThen, pNow).ok) return null;
  const all: Mover[] = codes.map((code) => ({ code, name: countryNames.get(code) ?? code, from: pThen.get(code)!, to: pNow.get(code)!,
    fromValue: then.get(code)! * scale, toValue: now.get(code)! * scale }));
  const by = (dir: 1 | -1) => all.filter((m) => dir * (m.from - m.to) > 0)
    .sort((a, b) => dir * ((b.from - b.to) - (a.from - a.to)) || a.to - b.to).slice(0, 5);
  return { from: fromYear, to: r.year, count: codes.length, risers: by(1), fallers: by(-1), source };
}

/**
 * The change-over-time story for a ranking page, or null when the source has no comparable annual series. Never throws and
 * never waits more than 10 s: the page streams this part (Suspense), and a slow or failing source only drops the section.
 * Deduplicated per request with React `cache`, so the lead slot and the Discovery slot share one fetch.
 */
export const rankingHistoryStory = cache(async (r: Ranking): Promise<HistoryStory | null> => {
  if (!supportsHistory(r)) return null;
  try {
    const series = await Promise.race([annualSeries(r), new Promise<null>((resolve) => setTimeout(() => resolve(null), 10000))]);
    if (!series) return null;
    return historyStory(r, series.byYear, series.scale, (code) => countryNames.get(code) ?? code);
  } catch {
    return null;
  }
});
