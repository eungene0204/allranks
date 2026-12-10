import { getText } from "../lib/http.mts";
import type { Ctx, Fetched, Item } from "../lib/types.mts";

const API = "https://api.imf.org/external/sdmx/2.1/data/IMF.RES,WEO";

/** WEO codes that are not ISO alpha-3: West Bank and Gaza, Kosovo. */
const WEO_CODES: Record<string, string> = { WBG: "PSE", KOS: "UNK" };

const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

/**
 * Last calendar year of actual (not IMF-estimated) data. WEO states it as "2025" or as a fiscal year "FY2024/25",
 * and each country's METHODOLOGY_NOTES says how fiscal years map to calendar years: "FY(t-1/t) = CY(t)" means the
 * later year, "FY(t/t+1) = CY(t)" the earlier one. Without a mapping note the earlier year is assumed (the cautious choice).
 */
function latestActualYear(latest: string | undefined, notes: string | undefined): number | undefined {
  const fy = latest?.match(/^FY(\d{4})\/(\d{2,4})$/);
  if (fy) return /FY\(t-1\/t\)\s*=\s*CY\(t\)/.test(notes ?? "") ? Number(fy[1]) + 1 : Number(fy[1]);
  const y = latest?.match(/^(\d{4})$/);
  return y ? Number(y[1]) : undefined;
}

/**
 * IMF World Economic Outlook (SDMX API, all countries): one indicator, newest year for which at least `minCountries`
 * countries report actual data. IMF estimates and projections for later years are left out, country by country.
 */
export function imfWeo(opts: { indicator: string; minCountries?: number; name: string; note?: string }) {
  const { indicator, minCountries = 120 } = opts;
  return async ({ countries }: Ctx): Promise<Fetched> => {
    const now = new Date().getFullYear();
    const xml = await getText(`${API}/.${indicator}.A?startPeriod=${now - 4}&endPeriod=${now}`);
    const published = xml.match(/PUBLICATION_DATE="(\d{4}-\d{2})/)?.[1];

    const latest = new Map<string, number>();
    for (const m of xml.matchAll(/<Group ([^>]*)\/>/g)) {
      const a = attrs(m[1]);
      const year = a.COUNTRY && latestActualYear(a.LATEST_ACTUAL_ANNUAL_DATA, a.METHODOLOGY_NOTES);
      if (a.COUNTRY && year) latest.set(a.COUNTRY, year);
    }
    const byYear = new Map<number, Item[]>();
    for (const m of xml.matchAll(/<Series ([^>]*)>([\s\S]*?)<\/Series>/g)) {
      const code3 = attrs(m[1]).COUNTRY;
      const c = countries.byCode3.get(WEO_CODES[code3] ?? code3); // WEO aggregates (G001 "World", …) are not countries
      const lastActual = latest.get(code3);
      if (!c || !lastActual) continue;
      for (const o of m[2].matchAll(/<Obs ([^>]*)\/>/g)) {
        const { TIME_PERIOD, OBS_VALUE } = attrs(o[1]);
        const year = Number(TIME_PERIOD), value = Number(OBS_VALUE);
        if (year > lastActual || !Number.isFinite(value)) continue;
        if (!byYear.has(year)) byYear.set(year, []);
        byYear.get(year)!.push({ name: c.name, country: c.code, value });
      }
    }
    const year = [...byYear.keys()].sort((a, b) => b - a).find((y) => byYear.get(y)!.length >= minCountries);
    if (!year) throw new Error(`IMF WEO ${indicator}: no year with ${minCountries}+ countries of actual data`);
    return {
      year,
      source: {
        kind: "api",
        name: opts.name,
        url: `https://data.imf.org/en/datasets/IMF.RES:WEO`,
        license: "© International Monetary Fund; free to reuse with attribution (IMF terms of use)",
        note: [`World Economic Outlook database${published ? ` published ${published}` : ""}; only actual data, not IMF estimates.`, opts.note].filter(Boolean).join(" "),
      },
      items: byYear.get(year)!,
    };
  };
}
