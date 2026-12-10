import { getText } from "../lib/http.mts";
import type { Ctx, Fetched, Item } from "../lib/types.mts";

const PAGE = "https://www.speedtest.net/global-index";

type Row = { download_mbps: string; month: string; country: { country_name: string; country_code: string } };
type Results = { mobileMedian: Row[]; fixedMedian: Row[] };

let cached: Promise<Results> | undefined;
/** The Global Index page embeds its country tables as `var results = {...}`; read that rather than the rendered table. */
const results = () =>
  (cached ??= getText(PAGE).then((html) => {
    const at = html.indexOf("var results = ");
    if (at < 0) throw new Error("Ookla page no longer embeds `var results` — layout changed");
    const json = html.slice(at + "var results = ".length);
    // raw_decode equivalent: the object ends at the first `;` that leaves the braces balanced.
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let i = 0; i < json.length; i++) {
      const ch = json[i];
      if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) { end = i + 1; break; }
    }
    if (end < 0) throw new Error("Could not find the end of the embedded Ookla results object");
    return JSON.parse(json.slice(0, end)) as Results;
  }));

/** Ookla Speedtest Global Index, read directly from speedtest.net: median download speed by country. */
export function ooklaSpeed(platform: "fixed" | "mobile") {
  return async ({ countries }: Ctx): Promise<Fetched> => {
    const rows = (await results())[platform === "fixed" ? "fixedMedian" : "mobileMedian"];
    if (!rows?.length) throw new Error(`Ookla ${platform} median table is empty`);
    const month = rows[0].month; // "YYYY-MM": the Index month, a rolling quarter ending then
    const items: Item[] = [];
    const unmatched: string[] = [];
    for (const r of rows) {
      const c = countries.byCode2.get(r.country.country_code) ?? countries.byName(r.country.country_name);
      const value = Number(r.download_mbps);
      if (c && Number.isFinite(value)) items.push({ name: c.name, country: c.code, value });
      else unmatched.push(r.country.country_name);
    }
    if (unmatched.length) console.warn(`  ! Ookla ${platform}: could not match ${unmatched.length} name(s): ${unmatched.join(", ")}`);
    return {
      year: +month.slice(0, 4),
      asOf: month,
      source: {
        kind: "api",
        name: "Ookla Speedtest Global Index",
        url: PAGE,
        license: "© Ookla; country medians as published on the Speedtest Global Index",
        note: "Median download speed over a rolling three months ending in the Index month.",
      },
      items,
    };
  };
}
