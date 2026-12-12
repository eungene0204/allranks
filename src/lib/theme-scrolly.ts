import { countryInText } from "./insight-engine.ts";
import { formatValue, ranked } from "./format.ts";
import { MEASURE_WORDING } from "./measure-wording.ts";
import { classifySemantics } from "./semantics.ts";
import type { LeaderFlip } from "./theme-story.ts";
import type { RankMatrix } from "./theme-content";

// Theme scrollytelling (FR-155): the rank matrix (countries × chapters) stays in view while the reader scrolls through a few
// steps, each a chapter of the theme's story told from the matrix itself. A step names its rows (countries) and columns
// (chapters); the matrix dims the rest, and on phones the step shows just those cells (ThemeScrolly). The step's title is the
// finding itself ("Switzerland: #1 on Big Mac price, #171 of 185 on inflation"), so the titles alone tell the story. Every
// title and sentence is read off the matrix cells, so it can never disagree with the chart. Pure: checked by
// scripts/insights-check.mts.

export type ThemeStep = {
  /** Stable id of the step's kind (analytics, React keys): "regular", "flip", "gap", "second", "held", "whole". */
  chapter: string;
  /** The finding as a headline, computed from the cells. */
  title: string;
  /** One or two sentences that add what the title does not say. */
  text: string;
  rows: string[];
  cols: string[];
  /** The question this step leaves open; the next step answers it. */
  ask?: string;
  /** The step places the reader's own country (ThemeReaderStep). */
  reader?: boolean;
  /** "k of n" bars, drawn against the halfway mark. */
  bars?: { label: string; k: number; n: number }[];
  /** A fixed group of countries on one measure, or on two shares of the same whole added up. */
  compare?: StepCompare;
};

export type StepCompare = {
  label: string;
  /** Names of the stacked parts, when there are two. */
  parts?: string[];
  /** Highest first. `widths`: percent of the bar's full length, one per part. `on`: named by the step. */
  rows: { code: string; name: string; flag: string; value: string; widths: number[]; on: boolean }[];
  /** Countries of the group the source has no figure for. */
  missing: string[];
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "AI supercomputers", "GDP per person", "Big Mac price" keep their capitals; "Share of children" → "share of children". */
const low = (label: string) => (/^[A-Z][a-z]+(?:\s+[a-z(]|$)/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label);
const ord = (k: number | undefined) => (k === undefined ? "not listed" : `#${k}`);

type Row = RankMatrix["rows"][number];

/** A price level against a rate of change: the two answer different questions, which is the plain reading of the gap. */
function levelVsChange(m: RankMatrix, a: number, b: number): boolean {
  const t = (i: number) => classifySemantics(m.columns[i].ranking).type;
  const change = (x: string) => x === "rate-of-change" || x === "growth-rate";
  return (t(a) === "product-price" && change(t(b))) || (t(b) === "product-price" && change(t(a)));
}

/** The table whose first ten the matrix countries hold most, with every country of that first ten that is also in another one,
 *  in table order. Those are counted over the full tables: the matrix shows at most 12 countries, so its rows would miss some. */
function mostHeld(m: RankMatrix): { i: number; codes: string[] } {
  const firstTen = m.columns.map((c) => ranked(c.ranking).filter((e) => e.rank <= 10).map((e) => e.country!));
  const inMatrix = (i: number) => m.rows.filter((r) => (r.ranks[i] ?? 99) <= 10).length;
  const i = m.columns.map((_, k) => k).sort((x, y) => inMatrix(y) - inMatrix(x))[0];
  return { i, codes: firstTen[i].filter((c) => firstTen.some((other, j) => j !== i && other.includes(c))) };
}

const wholeTitle = (m: RankMatrix) => {
  const N = m.columns.length, everywhere = m.rows.find((r) => r.top10 === N);
  return everywhere ? `${cap(countryInText(everywhere.name))} is in the first ten of all ${N} tables` : `No country is in the first ten of all ${N} tables`;
};

/** First-ten counts as plain notes under the full table, for a theme whose steps tell a story of their own (theme-stories.ts). */
export function matrixNotes(m: RankMatrix): string[] {
  const most = m.rows.filter((r) => r.top10 === m.rows[0].top10).map((r) => countryInText(r.name));
  const held = mostHeld(m);
  return [
    most.length > 3 ? `${most.length} countries are each in the first ten of ${m.rows[0].top10} of the ${m.columns.length} tables, the most of any.`
      : `${cap(most.length > 1 ? `${most.slice(0, -1).join(", ")} and ${most[most.length - 1]}` : most[0])} ${most.length > 1 ? "are each" : "is"} in the first ten of ${m.rows[0].top10} of the ${m.columns.length} tables, the most of any country.`,
    `${held.codes.length === 10 ? "All ten" : held.codes.length} of the first ten on ${low(m.columns[held.i].label)} are also in the first ten of at least one other table.`,
    `${wholeTitle(m)}.`,
  ];
}

/** Three to six steps, or none when the matrix has too little to step through (fewer than three rows or two steps of story). */
export function themeScrollSteps(m: RankMatrix, flip?: LeaderFlip): ThemeStep[] {
  if (m.rows.length < 3) return [];
  const steps: ThemeStep[] = [];
  const N = m.columns.length;
  const colId = (i: number) => m.columns[i].ranking.id;
  const top = (row: Row) => row.ranks.flatMap((k, i) => (k !== undefined && k <= 10 ? [i] : []));
  const listed = (row: Row) => row.ranks.map((k, i) => ({ k, i })).filter((x): x is { k: number; i: number } => x.k !== undefined);
  const bestOf = (row: Row) => listed(row).sort((x, y) => x.k - y.k || x.i - y.i)[0];
  /** The row's lowest position relative to its table's length (#135 of 162 is lower than #99 of 185). */
  const weakestOf = (row: Row) => listed(row).sort((x, y) => y.k / m.columns[y.i].n - x.k / m.columns[x.i].n || x.i - y.i)[0];
  const [first, second] = m.rows;
  const name = (row: Row) => countryInText(row.name);
  const label = (i: number) => low(m.columns[i].label);

  // 1. The country that keeps coming up: the title counts its first-ten places, the text names its highest one.
  const b1 = bestOf(first);
  steps.push({ chapter: "regular", rows: [first.code], cols: top(first).map(colId),
    title: `${cap(name(first))} is in the first ten of ${first.top10} of the ${N} tables`,
    text: b1 ? `Its highest place is ${ord(b1.k)} on ${label(b1.i)}. Each table has its own source and year.` : "Each table has its own source and year." });

  // 2. Two leaders: the theme's first-place swap, when both countries and both tables are in the matrix.
  const ia = flip ? m.columns.findIndex((c) => c.ranking.id === flip.a.id) : -1;
  const ib = flip ? m.columns.findIndex((c) => c.ranking.id === flip.b.id) : -1;
  const rx = flip && m.rows.find((r) => r.code === flip.x.code), ry = flip && m.rows.find((r) => r.code === flip.y.code);
  if (flip && ia >= 0 && ib >= 0 && rx && ry && rx.ranks[ia] === 1 && ry.ranks[ib] === 1) steps.push({ chapter: "flip", rows: [rx.code, ry.code], cols: [colId(ia), colId(ib)],
    title: `${cap(countryInText(rx.name))} is #1 on ${label(ia)}, ${countryInText(ry.name)} on ${label(ib)}`,
    text: `Swap the tables and the order changes: on ${label(ia)}, ${countryInText(ry.name)} is ${ord(ry.ranks[ia])}; on ${label(ib)}, ${countryInText(rx.name)} is ${ord(rx.ranks[ib])}.` });

  // 3. The most frequent country's weakest chapter: its lowest position for the table's length, or a table that does not list it.
  const missing = first.ranks.findIndex((k) => k === undefined);
  const w1 = weakestOf(first);
  if (missing >= 0) steps.push({ chapter: "gap", rows: [first.code], cols: [colId(missing)],
    title: `${cap(name(first))} is not listed in ${label(missing)}`,
    text: "A missing country can mean the source does not cover it, not that it ranks last." });
  else if (w1 && b1 && w1.k > 10 && w1.k / m.columns[w1.i].n > 0.5) steps.push({ chapter: "gap", rows: [first.code], cols: [colId(b1.i), colId(w1.i)],
    title: `${cap(name(first))}: ${ord(b1.k)} on ${label(b1.i)}, ${ord(w1.k)} of ${m.columns[w1.i].n} on ${label(w1.i)}`,
    text: levelVsChange(m, b1.i, w1.i)
      ? "A price level says how expensive something is; a rate of change says how fast prices moved during the year. The two can sit far apart."
      : `The same country can sit near the top of one table and in the lower half of another: each measures something different.` });

  // 4. Another regular, when it is not already one of the two leaders: its highest place in the title, its lowest in the text.
  if (second && !steps.some((s) => s.rows.includes(second.code))) {
    const best = bestOf(second), weak = weakestOf(second);
    const lowNote = weak && weak.k > 10 && weak.k / m.columns[weak.i].n > 0.5;
    steps.push({ chapter: "second", rows: [second.code], cols: [...new Set([...top(second), ...(lowNote ? [weak.i] : [])])].map(colId),
      title: `${cap(name(second))} is in the first ten of ${second.top10} tables${best ? `, ${ord(best.k)} on ${label(best.i)}` : ""}`,
      text: lowNote ? `Yet on ${label(weak.i)} it is ${ord(weak.k)} of ${m.columns[weak.i].n}.` : `Its places elsewhere stay in the upper half of each table.` });
  }

  // 5. The chapter these countries hold most: the column with the most first-ten cells among the matrix rows.
  const held = mostHeld(m);
  if (held.codes.length >= 3) {
    const nameOf = new Map(ranked(m.columns[held.i].ranking).map((e) => [e.country!, e.name]));
    const names = held.codes.map((c) => countryInText(m.rows.find((r) => r.code === c)?.name ?? nameOf.get(c)!));
    steps.push({ chapter: "held", rows: m.rows.filter((r) => held.codes.includes(r.code)).map((r) => r.code), cols: [colId(held.i)],
      title: `${held.codes.length} of the first ten on ${label(held.i)} also make the first ten elsewhere`,
      text: `${cap(names.slice(0, -1).join(", "))} and ${names[names.length - 1]} each appear in at least one other first ten in this theme.` });
  }

  // 6. The whole picture: is any country in every first ten?
  steps.push({ chapter: "whole", rows: [], cols: [],
    title: wholeTitle(m),
    text: "Read across a row for one country in every chapter, or down a column for one chapter. Positions come from different sources and periods and are not added up." });
  return steps.length >= 4 ? steps : [];
}

/** The front page's featured profile: two countries' positions across a few of the theme's tables, and the one gap that
 *  breaks the first country's pattern. Columns: the first chapter, the lead country's highest and lowest places, and the
 *  second country's lowest — at most four, in chapter order. Undefined when neither country has a place in the lower half of
 *  a table (no surprise to show). Pure: checked by scripts/insights-check.mts. */
export type ThemeProfile = {
  /** `hint`: the unit and what #1 means ("barrels per day · #1 = most oil"). */
  cols: { id: string; label: string; n: number; period: string; hint?: string }[];
  /** `values`: the printed figure behind each rank, so the size of a gap shows next to the order. */
  countries: { code: string; name: string; flag: string; ranks: (number | undefined)[]; values: (string | undefined)[] }[];
  /** "Switzerland is #1 on Big Mac price but #171 of 185 on inflation." */
  surprise: string;
  /** What the two countries' figures say, in words: "China produces far more oil, while Denmark generates a far larger share
   *  of its electricity from renewables." Undefined when the two share no table they differ on (the surprise stands in). */
  reading?: string;
  /** The question the reading leads to, and the table that answers it. */
  next?: { question: string; id: string };
  /** The cells the reading (or else the surprise) names: [country code, column id]. */
  marks: [string, string][];
};

/** Values within 10% of the larger one are "close": no one is said to have more. */
const CLOSE = 0.1;

/** The reading and the next question. `cols` are matrix column indexes; `strong` and `weak` the lead's highest and lowest. */
function profileReading(m: RankMatrix, lead: Row, other: Row, cols: number[], strong: number, weak: number): Pick<ThemeProfile, "reading" | "next" | "marks"> | undefined {
  type Pair = { i: number; top: Row; far: boolean; close: boolean; gap: number };
  const pairs = cols.flatMap((i): Pair[] => {
    const r = m.columns[i].ranking;
    const value = (row: Row) => r.items.find((x) => x.country === row.code)?.value;
    const a = value(lead), b = value(other);
    if (a === undefined || b === undefined || !MEASURE_WORDING[r.id]) return [];
    const hi = Math.max(a, b), lo = Math.min(a, b);
    // Double, and for a share also ten points apart: 0.2% against 0.1% is not "far more".
    const far = lo > 0 && hi >= 2 * lo && (r.suffix.trim() !== "%" || hi - lo >= 10);
    const close = hi - lo <= CLOSE * Math.max(Math.abs(a), Math.abs(b)) || formatValue(r, a) === formatValue(r, b);
    return [{ i, top: a >= b ? lead : other, far, close, gap: Math.abs(lead.ranks[i]! - other.ranks[i]!) / m.columns[i].n }];
  });
  const widest = (row: Row, prefer: number) => pairs.filter((p) => p.top === row && !p.close).sort((x, y) => Number(y.i === prefer) - Number(x.i === prefer) || y.gap - x.gap)[0];
  const mine = widest(lead, strong), theirs = widest(other, weak);
  const first = mine ?? theirs;
  if (!first) return undefined;
  const wording = (p: Pair) => MEASURE_WORDING[m.columns[p.i].ranking.id];
  const say = (p: Pair) => wording(p).more.replace("{c}", countryInText(p.top.name)).replace("{far}", p.far ? "far " : "");
  const alike = pairs.find((p) => p.close && p.i === weak) ?? pairs.find((p) => p.close);
  const reading = mine && theirs ? `${say(mine)}, while ${say(theirs)}`
    : alike ? `${say(first)}, but the two are close on ${/\bshare\b/i.test(m.columns[alike.i].label) ? "the " : ""}${low(m.columns[alike.i].label)}` : say(first);
  // Ask about the leaders of a table neither country already leads: "who is #1?" is not a question when the chart shows it.
  const asked = [first, theirs, alike, ...pairs].find((p) => p && lead.ranks[p.i] !== 1 && other.ranks[p.i] !== 1);
  return {
    reading: `${cap(reading)}.`,
    next: asked && { question: `What about ${wording(asked).leaders}?`, id: m.columns[asked.i].ranking.id },
    marks: [mine, theirs].flatMap((p): [string, string][] => (p ? [[p.top.code, m.columns[p.i].ranking.id]] : [])),
  };
}

export function themeProfile(m: RankMatrix): ThemeProfile | undefined {
  if (m.rows.length < 2) return undefined;
  const listed = (row: Row) => row.ranks.map((k, i) => ({ k, i })).filter((x): x is { k: number; i: number } => x.k !== undefined);
  const best = (row: Row) => listed(row).sort((x, y) => x.k - y.k || x.i - y.i)[0];
  const weak = (row: Row) => listed(row).sort((x, y) => y.k / m.columns[y.i].n - x.k / m.columns[x.i].n || x.i - y.i)[0];
  const gapOf = (row: Row) => { const b = best(row), w = weak(row); return b && w && w.k > 10 && w.k / m.columns[w.i].n > 0.5 ? { b, w } : undefined; };
  const [a, second] = m.rows;
  const ga = gapOf(a), gb = gapOf(second);
  const lead = ga ? a : gb ? second : undefined;
  const g = ga ?? gb;
  if (!lead || !g) return undefined;
  const other = lead === a ? second : a;
  const wo = weak(other);
  const idx = [...new Set([0, g.b.i, g.w.i, ...(wo ? [wo.i] : [])])].slice(0, 4).sort((x, y) => x - y);
  const label = (i: number) => low(m.columns[i].label);
  return {
    cols: idx.map((i) => ({ id: m.columns[i].ranking.id, label: m.columns[i].label, n: m.columns[i].n, period: String(m.columns[i].ranking.asOf ?? m.columns[i].ranking.year), hint: MEASURE_WORDING[m.columns[i].ranking.id]?.hint })),
    countries: [lead, other].map((r) => ({ code: r.code, name: r.name, flag: r.flag, ranks: idx.map((i) => r.ranks[i]), values: idx.map((i) => {
      const { ranking } = m.columns[i], v = ranking.items.find((x) => x.country === r.code)?.value;
      return v === undefined ? undefined : formatValue(ranking, v);
    }) })),
    surprise: `${cap(countryInText(lead.name))} is #${g.b.k} on ${label(g.b.i)} but #${g.w.k} of ${m.columns[g.w.i].n} on ${label(g.w.i)}.`,
    marks: [[lead.code, m.columns[g.b.i].ranking.id], [lead.code, m.columns[g.w.i].ranking.id]],
    ...profileReading(m, lead, other, idx, g.b.i, g.w.i),
  };
}
