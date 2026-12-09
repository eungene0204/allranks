import { formatValue } from "./format.ts";
import { isCountryList, rankingEntity } from "./entity.ts";
import { profileRanking, times } from "./insight-engine.ts";
import type { Ranking } from "./types";

// "At a glance": the three numbers a reader needs before the chart — who is #1, what a typical entry looks like (the median), and
// how far apart they are — plus, for country lists, the same comparison for any country the reader pins. One function computes
// them so the strip at the top of the page and the pinned country use the same arithmetic, in the table's number format.

export type PinRow = { code: string; name: string; flag: string; rank: number; value: string; /** The same comparison as `gap`, for this row. */
  vsMedian: string };

export type Glance = {
  leader: { name: string; value: string };
  median: string;
  /** #1 against the median ("4.2× the median", "27.3 points above the median"), or for totals #1's share ("70% of the listed total"). */
  gap: string;
  /** What `gap` compares: "#1 against the median" or "#1's share of the listed total". */
  gapLabel: string;
  /** What the rows are ("countries", "athletes"). */
  noun: string;
  n: number;
  /** Country lists only: every row, for the pin picker. */
  rows: PinRow[] | null;
};

/**
 * How a value compares with the median, by the kind of number (src/lib/insight-engine.ts):
 *  - amounts (quantity, never negative, not a percentage): a multiple from 2× up to 50×, otherwise a percentage above or below.
 *    From 50× the median is no useful yardstick (a long tail of small entries: "6,830× the median"), so the gap is a difference.
 *  - levels, percentages and very skewed amounts: a difference, in points for percentages, scores and indices
 */
function versusMedian(r: Ranking, kind: string, v: number, median: number): string {
  if (v === median) return "level with the median";
  const percent = /%/.test(r.unit) || r.suffix === "%";
  if (kind === "quantity" && !percent && median > 0 && v >= 0) {
    const ratio = v / median;
    if (ratio >= 2 && ratio < 50) return `${times(ratio)}× the median`;
    if (ratio > 0.02 && ratio <= 0.5) return `${times(1 / ratio)}× below the median`;
    if (ratio > 0.5 && ratio < 2) {
      const pct = Math.round(Math.abs(ratio - 1) * 100);
      return pct === 0 ? "level with the median" : `${pct}% ${ratio > 1 ? "above" : "below"} the median`;
    }
  }
  const diff = formatValue(r, Math.abs(v - median));
  if (!/[1-9]/.test(diff)) return "level with the median";
  const shown = diff.endsWith("%") ? `${diff.slice(0, -1)} points`
    : /^[\d.,]+$/.test(diff) && /score|index|rating|points|scale|\(0[–-]\d+\)|1[–-]\d+/i.test(r.unit) ? `${diff} points`
    : /^[\d.,]+$/.test(diff) && /^years?\b/i.test(r.unit) ? `${diff} years`
    : diff;
  return `${shown} ${v > median ? "above" : "below"} the median`;
}

/** A share of the listed total, never shown as 0%: "70%", "0.4%", "<0.1%". */
const share = (v: number, total: number) => {
  const p = (v / total) * 100;
  return p >= 10 ? `${Math.round(p)}%` : p >= 0.1 ? `${p.toFixed(1).replace(/\.0$/, "")}%` : "<0.1%";
};

/** Null when the values are not amounts or levels (positions, yes/no, mixed currencies) or the list is too short to have a median. */
export function rankingGlance(r: Ranking): Glance | null {
  const p = profileRanking(r);
  if (!(p.kind === "quantity" || p.kind === "level") || p.n < 5 || p.distinct <= 2) return null;
  const [a] = p.entries;
  const countries = isCountryList(r);
  // Totals (GDP, investment, tonnes) are compared by share: against a median of small entries, #1 is a meaningless "6,544×".
  const total = p.additive && p.negatives === 0 ? p.sorted.reduce((sum, v) => sum + v, 0) : 0;
  const relate = (v: number) => (total > 0 ? `${share(v, total)} of the listed total` : versusMedian(r, p.kind, v, p.median));
  return {
    leader: { name: a.name, value: formatValue(r, a.value) },
    median: formatValue(r, p.median),
    gap: relate(a.value),
    gapLabel: total > 0 ? "#1’s share of the listed total" : "#1 against the median",
    noun: rankingEntity(r).many,
    n: p.n,
    rows: countries
      ? p.entries.filter((e) => e.country).map((e) => ({
          code: e.country, name: e.name, flag: e.flag, rank: e.rank, value: formatValue(r, e.value), vsMedian: relate(e.value),
        }))
      : null,
  };
}
