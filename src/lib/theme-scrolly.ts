import { countryInText } from "./insight-engine.ts";
import type { LeaderFlip } from "./theme-story.ts";
import type { RankMatrix } from "./theme-content";

// Theme scrollytelling (FR-155): the rank matrix (countries × chapters) stays in view while the reader scrolls through a few
// steps, each a chapter of the theme's story told from the matrix itself. A step names its rows (countries) and columns
// (chapters); the matrix dims the rest. Every sentence is read off the matrix cells, so it can never disagree with the chart.
// Pure: checked by scripts/insights-check.mts.

export type ThemeStep = { chapter: string; text: string; rows: string[]; cols: string[] };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "AI supercomputers", "GDP per person" keep their capitals; "Share of children" → "share of children". */
const low = (label: string) => (/^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label);
const ord = (k: number | undefined) => (k === undefined ? "not listed" : `#${k}`);

/** Three to six steps, or none when the matrix has too little to step through (fewer than three rows or two steps of story). */
export function themeScrollSteps(m: RankMatrix, flip?: LeaderFlip): ThemeStep[] {
  if (m.rows.length < 3) return [];
  const steps: ThemeStep[] = [];
  const colId = (i: number) => m.columns[i].ranking.id;
  const top = (row: RankMatrix["rows"][number]) => row.ranks.flatMap((k, i) => (k !== undefined && k <= 10 ? [i] : []));
  const [first, second] = m.rows;
  const name = (row: RankMatrix["rows"][number]) => countryInText(row.name);

  // 1. The country that keeps coming up.
  steps.push({ chapter: "Who keeps coming up", rows: [first.code], cols: top(first).map(colId),
    text: `${cap(name(first))} is in the first ten of ${first.top10} of the ${m.columns.length} tables.` });

  // 2. Two leaders: the theme's first-place swap, when both countries and both tables are in the matrix.
  const ia = flip ? m.columns.findIndex((c) => c.ranking.id === flip.a.id) : -1;
  const ib = flip ? m.columns.findIndex((c) => c.ranking.id === flip.b.id) : -1;
  const rx = flip && m.rows.find((r) => r.code === flip.x.code), ry = flip && m.rows.find((r) => r.code === flip.y.code);
  if (flip && ia >= 0 && ib >= 0 && rx && ry) steps.push({ chapter: "Two leaders", rows: [rx.code, ry.code], cols: [colId(ia), colId(ib)],
    text: `On ${low(m.columns[ia].label)}, ${countryInText(rx.name)} is ${ord(rx.ranks[ia])} and ${countryInText(ry.name)} ${ord(ry.ranks[ia])}; on ${low(m.columns[ib].label)}, ${countryInText(ry.name)} is ${ord(ry.ranks[ib])} and ${countryInText(rx.name)} ${ord(rx.ranks[ib])}.` });

  // 3. The most frequent country's weakest chapter: its lowest position, or a table that does not list it.
  const weak = first.ranks.map((k, i) => ({ k, i })).sort((x, y) => (y.k ?? Infinity) - (x.k ?? Infinity))[0];
  if (weak && (weak.k === undefined || weak.k > 10)) steps.push({ chapter: "A gap in the pattern", rows: [first.code], cols: [colId(weak.i)],
    text: weak.k === undefined ? `${cap(name(first))} is not listed in ${low(m.columns[weak.i].label)}, which can mean the source does not cover it.`
      : `On ${low(m.columns[weak.i].label)}, ${name(first)} is ${ord(weak.k)} of ${m.columns[weak.i].n}.` });

  // 4. Another regular, when it is not already one of the two leaders.
  if (second && !steps.some((s) => s.rows.includes(second.code))) {
    const best = second.ranks.map((k, i) => ({ k, i })).filter((x) => x.k !== undefined).sort((x, y) => x.k! - y.k!)[0];
    steps.push({ chapter: "Another regular", rows: [second.code], cols: top(second).map(colId),
      text: `${cap(name(second))} is in the first ten of ${second.top10} tables${best ? `, highest at ${ord(best.k)} on ${low(m.columns[best.i].label)}` : ""}.` });
  }

  // 5. The chapter these countries hold most: the column with the most first-ten cells among the matrix rows.
  const held = m.columns.map((_, i) => ({ i, codes: m.rows.filter((r) => (r.ranks[i] ?? 99) <= 10).map((r) => r.code) })).sort((x, y) => y.codes.length - x.codes.length)[0];
  if (held && held.codes.length >= 3) steps.push({ chapter: "One chapter, the same names", rows: held.codes, cols: [colId(held.i)],
    text: `${held.codes.length} of the first ten on ${low(m.columns[held.i].label)} are countries that also make the first ten elsewhere in this theme.` });

  // 6. The whole picture.
  steps.push({ chapter: "The whole picture", rows: [], cols: [], text: `Read across a row for one country in every chapter, or down a column for one chapter. Positions come from different sources and periods and are not added up.` });
  return steps.length >= 4 ? steps : [];
}
