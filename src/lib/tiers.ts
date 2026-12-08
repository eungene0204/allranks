import "server-only";
import { countryInfo } from "./data";
import { formatValue, ranked } from "./format";
import { allowsMultiple, headlineValue, ORDINAL_UNIT } from "./story";
import { editorialProfile } from "./editorial-profiles";
import type { Ranking } from "./types";
import { isCountryList } from "./entity";

// "Top vs bottom": the gap between the first and last ten entries and where each group sits on the map.
// Computed from the ranking's stored rows only; it describes the table, not why it looks this way.

export const TIER_REGIONS = ["Europe", "Asia", "Americas", "Africa", "Oceania"] as const;
export type TierRegion = (typeof TIER_REGIONS)[number] | "Other";

export type Tier = {
  label: string;
  median: number;
  formatted: string;
  /** Entries per region, in TIER_REGIONS order (then Other). */
  regions: { region: TierRegion; count: number }[];
  names: string[];
};

export type TierProfile = {
  size: number;
  total: number;
  top: Tier;
  bottom: Tier;
  /** One sentence on the gap, e.g. "The top 10's median is 31× the bottom 10's". */
  gap: string;
  /** One sentence on the regions, or "" when neither group is dominated by a region. */
  geography: string;
};

const median = (vs: number[]) => {
  const s = [...vs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function supportsTiers(r: Ranking): boolean {
  // Medians of amounts in different national currencies have no common scale.
  return editorialProfile(r).id !== "local-currency" && isCountryList(r) && r.items.length >= 30 && r.unit !== "yes/no (1=yes)" &&
    !ORDINAL_UNIT.test(r.unit) && r.unit !== "Rank" && r.items.every((item) => item.country);
}

function tier(r: Ranking, label: string, rows: ReturnType<typeof ranked>): Tier {
  const counts = new Map<TierRegion, number>();
  for (const row of rows) {
    const region = countryInfo(row.country)?.region;
    const key: TierRegion = (TIER_REGIONS as readonly string[]).includes(region ?? "") ? region as TierRegion : "Other";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const m = median(rows.map((row) => row.value));
  return {
    label,
    median: m,
    formatted: formatValue(r, m),
    regions: [...TIER_REGIONS, "Other" as const].map((region) => ({ region, count: counts.get(region) ?? 0 })).filter((x) => x.count > 0),
    names: rows.map((row) => row.name),
  };
}

const regionPhrase = (region: TierRegion) => region === "Americas" ? "the Americas" : region;

export function rankingTiers(r: Ranking, size = 10): TierProfile | null {
  if (!supportsTiers(r)) return null;
  const rows = ranked(r);
  const asc = r.order === "asc";
  const top = tier(r, asc ? `Lowest ${size}` : `Top ${size}`, rows.slice(0, size));
  const bottom = tier(r, asc ? `Highest ${size}` : `Bottom ${size}`, rows.slice(-size));
  if (top.median === bottom.median) return null;

  const hi = Math.max(top.median, bottom.median), lo = Math.min(top.median, bottom.median);
  const ratio = lo > 0 ? hi / lo : 0;
  const times = ratio >= 10 ? Math.round(ratio).toLocaleString("en-US") : (Math.round(ratio * 10) / 10).toLocaleString("en-US");
  const [first, last] = asc ? [bottom, top] : [top, bottom];
  const diff = Math.abs(top.median - bottom.median);
  const diffText = r.suffix.trim() === "%"
    ? `${headlineValue({ ...r, prefix: "", suffix: "" }, diff)} percentage points`
    : headlineValue(r, diff);
  const gap = allowsMultiple(r) && ratio >= 1.5
    ? `The typical (median) entry in the ${first.label.toLowerCase()} is ${times}× the typical entry in the ${last.label.toLowerCase()}.`
    : `The medians of the ${top.label.toLowerCase()} and ${bottom.label.toLowerCase()} are ${diffText} apart.`;

  const lead = (t: Tier) => [...t.regions].filter((x) => x.region !== "Other").sort((a, b) => b.count - a.count)[0];
  const [tl, bl] = [lead(top), lead(bottom)];
  const parts: string[] = [];
  if (tl && tl.count >= size * 0.5) parts.push(`${tl.count} of the ${top.label.toLowerCase()} are in ${regionPhrase(tl.region)}`);
  if (bl && bl.count >= size * 0.5) parts.push(`${bl.count} of the ${bottom.label.toLowerCase()} are in ${regionPhrase(bl.region)}`);
  const geography = parts.length ? `${parts.join(", while ")}.`.replace(/^./, (c) => c.toUpperCase()) : "";
  return { size, total: rows.length, top, bottom, gap, geography };
}
