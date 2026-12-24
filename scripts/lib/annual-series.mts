// Collects the publishers' yearly series ahead of time (scripts/history.mts). Pages never call these.
import { readFileSync } from "node:fs";
import path from "node:path";
import { hasAnnualSource, snapshotScale, type YearValues } from "../../src/lib/annual-source.ts";
import { misrecorded } from "../../src/lib/source-errors.ts";
import type { Ranking } from "../../src/lib/types";
import { parseCsv } from "./csv.mts";

type WorldBankRow = { countryiso3code: string; date: string; value: number | null };
const countryRows = JSON.parse(readFileSync(path.join(process.cwd(), "data/countries.json"), "utf8")) as { code: string; code3: string }[];
const countryCodes = new Map(countryRows.map((country) => [country.code3, country.code]));
export type FetchedSeries = { byYear: YearValues; source: string };

/** Every year's country values from the ranking's own source; null when they cannot be matched to the stored snapshot. */
export async function fetchAnnualSeries(r: Ranking, timeoutMs = 60000): Promise<FetchedSeries | null> {
  if (!hasAnnualSource(r)) return null;
  if (new URL(r.source.url!).hostname === "ourworldindata.org") return owidSeries(r, timeoutMs);
  const indicator = new URL(r.source.url!).pathname.split("/").at(-1)!;
  const currentYear = new Date().getFullYear();
  const firstYear = Math.max(1960, Math.min(r.year - 9, currentYear - 9));
  const url = `https://api.worldbank.org/v2/country/all/indicator/${encodeURIComponent(indicator)}?format=json&per_page=20000&date=${firstYear}:${currentYear}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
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
  if (snapshotScale(r, snapshotValues) === undefined) return null;
  return { byYear, source: url };
}

async function owidSeries(r: Ranking, timeoutMs: number): Promise<FetchedSeries | null> {
  const url = new URL(r.source.url!);
  url.pathname += ".csv";
  url.searchParams.set("useColumnShortNames", "true");
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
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
    return { byYear, source: url.toString() };
  }
  return null;
}
