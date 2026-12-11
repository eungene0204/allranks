import type { RankedEntry, Ranking } from "./types";

/** ISO alpha-2 code → flag emoji (regional-indicator letters). */
export const flagEmoji = (code: string) =>
  String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

/** Entries sorted by the ranking's order, each with its 1-based rank. */
const rankedCache = new WeakMap<Ranking, RankedEntry[]>();
export function ranked(r: Ranking): RankedEntry[] {
  const cached = rankedCache.get(r);
  if (cached) return cached;
  const sorted = [...r.items]
    .sort((a, b) => (r.order === "asc" ? a.value - b.value : b.value - a.value) || a.name.localeCompare(b.name));
  // Equal published values share a competition rank (1, 2, 2, 2, 5): a tie takes the rank of the group's first entry.
  const ranks: number[] = [];
  sorted.forEach((e, i) => ranks.push(i > 0 && e.value === sorted[i - 1].value ? ranks[i - 1] : i + 1));
  const entries = sorted
    .map((e, i) => ({
      rank: ranks[i],
      name: e.name,
      country: e.country ?? "",
      flag: e.country ? flagEmoji(e.country) : "",
      value: e.value,
      logo: e.logo ? `/logos/${e.logo}.png` : undefined,
      detail: e.detail,
    }));
  rankedCache.set(r, entries);
  return entries;
}

// ── The one number formatter ────────────────────────────────────────────────────────────────────────────────────────────
// Every surface (table, headline, chart labels, share cards, posters) prints a value through formatValue, so the same value reads
// the same everywhere. Rules (docs/visual-storytelling.md):
//   • three significant digits by default ("73.3", "22,005", "$301B"); the whole-number part is never cut. A ranking gets more
//     digits only when its top rows would otherwise print two different values identically;
//   • never more decimals than the source publishes (`decimals`), and percentages at most one decimal ("100%", "45.7%");
//   • a nonzero value never prints as zero: money and counts in K/M/B/T step down a unit ("$2M", not "$0.0B"), and a percentage
//     below 0.05 reads "<0.1%";
//   • suffixes K/M/B/T step up as values grow ("$1.2T", not "$1,200B"); raw figures of a million or more get one ("1.43B", or
//     "1.43 billion" in running text).

export type NumberFormat = Pick<Ranking, "prefix" | "suffix" | "decimals" | "unit"> & {
  /** The ranking's rows, used to choose its significant digits; or pass `digits` (client components get the number, not the rows). */
  items?: Ranking["items"];
  order?: Ranking["order"];
  digits?: number;
};

const LETTERS = ["", "K", "M", "B", "T"] as const;
const WORDS = ["", "thousand", "million", "billion", "trillion"] as const;
const SCALED_SUFFIX = /^([KMBT])(\s.*)?$/;
const BASE_DIGITS = 3;
const MAX_DIGITS = 5;

const numberFormats = new Map<number, Intl.NumberFormat>();
const fixed = (v: number, decimals: number) => {
  let f = numberFormats.get(decimals);
  if (!f) numberFormats.set(decimals, (f = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })));
  return f.format(v);
};

/** Decimals that give `digits` significant digits (never cutting the whole-number part), capped at `max`, but never rounding a nonzero value to 0. */
function decimalsFor(v: number, digits: number, max: number) {
  if (v === 0) return 0;
  const whole = Math.floor(Math.log10(Math.abs(v))) + 1;
  let d = Math.max(0, Math.min(max, digits - whole));
  while (d < 8 && Math.round(Math.abs(v) * 10 ** d) === 0) d++;
  return d;
}

function render(f: NumberFormat, v: number, digits: number, words: boolean): string {
  if (f.unit === "yes/no (1=yes)") return v === 1 ? "Yes" : "No";
  if (!Number.isFinite(v)) return "—";
  const sign = v < 0 ? "-" : "";
  const a = Math.abs(v);
  const suffix = f.suffix;
  if (suffix.trim() === "%") {
    if (a > 0 && a < 0.05) return `${sign ? ">-" : "<"}${f.prefix}0.1${suffix}`;
    return sign + f.prefix + fixed(a, decimalsFor(a, digits, Math.min(f.decimals, 1))) + suffix;
  }
  const scaled = SCALED_SUFFIX.exec(suffix);
  const plain = !/[a-z]/i.test(suffix);
  if (scaled || (plain && a >= 1e6)) {
    // Work in base units, then pick the letter that leaves 1–999 in front of it.
    const step = scaled ? LETTERS.indexOf(scaled[1] as (typeof LETTERS)[number]) : 0;
    const tail = scaled ? scaled[2] ?? "" : suffix;
    const base = a * 1000 ** step;
    let k = a === 0 ? step : Math.max(0, Math.min(4, Math.floor(Math.log10(base) / 3)));
    const body = (kk: number) => {
      const n = base / 1000 ** kk;
      // Below one thousand base units there is no letter: the source's own precision applies, in base units.
      // Decimals from the rounded value, so 0.9997 of a letter reads "1.00", not "1.000".
      return fixed(n, decimalsFor(n === 0 ? 0 : Number(n.toPrecision(digits)), digits, kk === 0 ? Math.max(0, f.decimals - 3 * step) : 8));
    };
    // 999.7 rounds to "1,000": say "1.00" of the next letter instead.
    if (k < 4 && Number(body(k).replace(/,/g, "")) >= 1000) k++;
    // Zero has no magnitude to name: "$0", not "$0B".
    if (a === 0) return f.prefix + "0" + tail;
    const unit = k === 0 ? "" : words && !scaled ? ` ${WORDS[k]}` : LETTERS[k];
    return sign + f.prefix + body(k) + unit + tail;
  }
  return sign + f.prefix + fixed(a, decimalsFor(a, digits, f.decimals)) + suffix;
}

const digitsCache = new WeakMap<object, number>();
/**
 * Significant digits for a ranking: three, or more when its top rows would otherwise print two different values the same way
 * (a reader comparing #2 and #3 must be able to see they differ). At most five.
 */
export function valueDigits(f: NumberFormat): number {
  if (f.digits) return f.digits;
  if (!f.items?.length) return BASE_DIGITS;
  const hit = digitsCache.get(f);
  if (hit) return hit;
  const top = [...new Set(f.items.map((i) => i.value))].sort((a, b) => (f.order === "asc" ? a - b : b - a)).slice(0, 12);
  let digits = BASE_DIGITS;
  while (digits < MAX_DIGITS && top.some((v, i) => i > 0 && render(f, v, digits, false) === render(f, top[i - 1], digits, false))) digits++;
  digitsCache.set(f, digits);
  return digits;
}

/** A value as every table, chart label, card and poster prints it. */
export function formatValue(f: NumberFormat, v: number): string {
  return render(f, v, valueDigits(f), false);
}

/** The same value for running text: identical digits, but raw figures above a million in words ("214 trillion"). */
export function formatInText(f: NumberFormat, v: number): string {
  return render(f, v, valueDigits(f), true);
}

/**
 * Two values for "from A to B (+P%)": printed with enough digits that a reader recomputing B/A − 1 from them lands within one
 * percentage point of P. Returns the two strings and the digits used.
 */
export function formatChange(f: NumberFormat, a: number, b: number, words = true): [string, string] {
  const shown = Math.round((b / a - 1) * 100);
  // The series behind a change is finer than the ranking's stored decimals, so here significant digits alone set the precision.
  const fine = { ...f, decimals: 8 };
  for (let digits = valueDigits(f); digits <= 8; digits++) {
    const [fa, fb] = [render(digits === valueDigits(f) ? f : fine, a, digits, words), render(digits === valueDigits(f) ? f : fine, b, digits, words)];
    const [pa, pb] = [parseFormatted(fa), parseFormatted(fb)];
    if (pa && Math.abs((pb / pa - 1) * 100 - shown) <= 1) return [fa, fb];
  }
  return [render(f, a, 8, words), render(f, b, 8, words)];
}

const SCALE_OF: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, T: 1e12, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
/** A printed value back to a number in base units ("$1.5T" → 1.5e12, "<0.1%" → 0.1): for checks on what the reader sees. */
/** A part of a whole as a percentage, never a misleading "0%": 70% · 4.2% · 0.3% · <0.1% (0 only when the part is 0). */
export function formatShare(part: number, whole: number): string {
  if (!(whole > 0) || part === 0) return "0%";
  const p = (part / whole) * 100;
  return p >= 10 ? `${Math.round(p)}%` : p >= 0.1 ? `${p.toFixed(1).replace(/\.0$/, "")}%` : "<0.1%";
}

export function parseFormatted(s: string): number {
  const m = /([-−])?[^\d]*?(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion|trillion|[KMBT](?![a-z]))?/.exec(s);
  if (!m) return NaN;
  return (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, "")) * (m[3] ? SCALE_OF[m[3]] : 1);
}
