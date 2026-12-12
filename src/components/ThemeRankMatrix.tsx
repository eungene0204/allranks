import Link from "next/link";
import type { RankMatrix } from "@/lib/theme-content";
import type { ThemeStep } from "@/lib/theme-scrolly";
import { CLEAR_LEAN, readerTables } from "@/lib/theme-stories";
import { countryInfo } from "@/lib/data";
import ThemeReaderStep from "./ThemeReaderStep";
import ThemeScrolly from "./ThemeScrolly";

/** Shade for a position: the first ten in the accent, darker nearer #1; the rest of the top half faint; below that, none. */
function shade(rank: number | undefined, n: number): string | undefined {
  if (rank === undefined) return undefined;
  if (rank <= 10) return `color-mix(in srgb, var(--accent) ${Math.round(78 - (rank - 1) * 5.5)}%, transparent)`;
  if (rank <= n / 2) return "color-mix(in srgb, var(--accent) 10%, transparent)";
  return undefined;
}

/**
 * A step's own cells, for phones (where the whole matrix would not fit): each country it names, with its position in each
 * chapter it names and the table's length, plus a track placing the position between #1 and the last. Steps naming many
 * countries and one chapter (the "same names" step) list the countries under that chapter instead.
 */
/** Columns the matrix shows at once beside the steps on a wide screen, roughly. */
const COLUMNS_IN_VIEW = 5;

function StepCells({ m, step }: { m: RankMatrix; step: ThemeStep }) {
  const cols = m.columns.map((c, i) => ({ c, i })).filter(({ c }) => step.cols.includes(c.ranking.id));
  const rows = m.rows.filter((r) => step.rows.includes(r.code));
  if (!rows.length || !cols.length) return null;
  // Chapters too far apart to be in view together: the step prints its cells on wide screens too.
  const apart = cols[cols.length - 1].i - cols[0].i >= COLUMNS_IN_VIEW;
  const cls = apart ? "theme-step-cells apart" : "theme-step-cells";
  const line = (label: string, k: number | undefined, n: number, key: string) => (
    <li key={key}>
      <span className="tsc-label">{label}</span>
      <span className="tsc-track" aria-hidden="true">{k !== undefined && <i style={{ left: `${(((k - 1) / Math.max(n - 1, 1)) * 100).toFixed(1)}%` }} />}</span>
      <span className={k !== undefined && k <= 10 ? "tsc-rank top" : "tsc-rank"}>{k === undefined ? "not listed" : <>#{k}<small> / {n}</small></>}</span>
    </li>
  );
  if (cols.length === 1 && rows.length > 2) {
    const { c, i } = cols[0];
    return <div className={cls}>
      <p className="tsc-head">{c.label}</p>
      <ul>{rows.map((r) => line(`${r.flag} ${r.name}`, r.ranks[i], c.n, r.code))}</ul>
    </div>;
  }
  return <div className={cls}>{rows.map((r) => <div key={r.code}>
    <p className="tsc-head">{r.flag} {r.name}</p>
    <ul>{cols.map(({ c, i }) => line(c.label, r.ranks[i], c.n, c.ranking.id))}</ul>
  </div>)}</div>;
}

/** "k of n" bars against the halfway mark: accented when clearly past it or short of it, grey when about half. */
function StepBars({ bars }: { bars: NonNullable<ThemeStep["bars"]> }) {
  return <ul className="theme-step-bars">{bars.map((b) => <li key={b.label}>
    <span>{b.label}</span><b>{b.k} of {b.n}</b>
    <span className={Math.abs(b.k / b.n - 0.5) >= CLEAR_LEAN ? "tsb-track over" : "tsb-track"} aria-hidden="true"><i style={{ width: `${((b.k / b.n) * 100).toFixed(1)}%` }} /></span>
  </li>)}<li className="tsb-key" aria-hidden="true"><span>half</span></li></ul>;
}

/** What a step shows beside its words: the reader's country, its bars, or (phones only) its own cells of the matrix. */
function StepFigure({ id, m, step }: { id: string; m: RankMatrix; step: ThemeStep }) {
  if (step.reader) return <ThemeReaderStep id={id} tables={readerTables(m, step.cols, (c) => countryInfo(c)?.name)} />;
  if (step.bars) return <StepBars bars={step.bars} />;
  return <StepCells m={m} step={step} />;
}

/**
 * Countries × chapters (src/lib/theme-content.ts rankMatrix): one row per country that is in the first ten of at least two
 * tables, one column per country table, each cell its position there. Reading across a row shows one country through every
 * chapter at once; reading down a column shows how much of the theme the same few countries hold.
 */
export default function ThemeRankMatrix({ id, matrix: m, steps = [], notes = [], added = [] }: { id: string; matrix: RankMatrix; steps?: ThemeStep[]; notes?: string[]; added?: string[] }) {
  // data-code / data-col let the scrollytelling steps (ThemeScrolly) pick out rows and chapters.
  const table = <div className="matrix-scroll" tabIndex={0} role="region" aria-label="Countries by chapter: positions in each table">
      <table className="matrix-table">
        <thead><tr>
          <th scope="col" className="matrix-corner">Country</th>
          {m.columns.map((c) => <th key={c.ranking.id} scope="col" data-col={c.ranking.id}>
            <Link href={`/ranking/${c.ranking.id}`}>{c.label}</Link>
            <span>#1 = {c.ranking.order === "asc" ? "lowest" : "highest"}{c.worse ? " · higher is worse" : ""} · {c.n} · {c.ranking.asOf ?? c.ranking.year}</span>
          </th>)}
        </tr></thead>
        <tbody>{m.rows.map((row) => <tr key={row.code} data-code={row.code}>
          <th scope="row"><Link href={`/country/${row.code}`}>{row.flag} {row.name}</Link></th>
          {row.ranks.map((k, i) => <td key={m.columns[i].ranking.id} data-col={m.columns[i].ranking.id} style={{ background: shade(k, m.columns[i].n) }}
            className={k !== undefined && k <= 10 ? "matrix-top" : undefined}
            title={k === undefined ? `${row.name} is not listed in ${m.columns[i].label}` : `${row.name}: #${k} of ${m.columns[i].n} in ${m.columns[i].label}`}>
            {k === undefined ? "—" : `#${k}`}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>;
  return <section className="theme-matrix" id="matrix" aria-labelledby="theme-matrix-title">
    <h2 id="theme-matrix-title">The same countries across every chapter</h2>
    <p className="muted">Each row is a country in the first ten of at least two tables; each cell is its position in that table. Darker means nearer #1. “#1” follows each table’s own order, so in a column marked “higher is worse” it is the worst result, not the best.{added.length > 0 && ` Added for this story: ${added.join(", ")}.`}</p>
    {steps.length ? <>
      <ThemeScrolly id={id} steps={steps} cells={steps.map((s) => <StepFigure key={s.chapter} id={id} m={m} step={s} />)}>{table}</ThemeScrolly>
      {/* Phones: the whole matrix on request, scrolling inside its own box so the page never scrolls sideways. */}
      <details className="matrix-full">
        <summary>View full comparison ({m.rows.length} countries × {m.columns.length} tables)</summary>
        {table}
      </details>
    </> : table}
    {notes.length > 0 && <ul className="matrix-notes" aria-label="Across the full table">{notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    <p className="comparison-note">“—”: not listed in that table, which can mean the source does not cover the country. Positions come from different sources and periods; the matrix does not add them into an overall score.</p>
  </section>;
}
