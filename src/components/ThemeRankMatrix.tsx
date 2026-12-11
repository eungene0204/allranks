import Link from "next/link";
import type { RankMatrix } from "@/lib/theme-content";
import type { ThemeStep } from "@/lib/theme-scrolly";
import ThemeScrolly from "./ThemeScrolly";

/** Shade for a position: the first ten in the accent, darker nearer #1; the rest of the top half faint; below that, none. */
function shade(rank: number | undefined, n: number): string | undefined {
  if (rank === undefined) return undefined;
  if (rank <= 10) return `color-mix(in srgb, var(--accent) ${Math.round(78 - (rank - 1) * 5.5)}%, transparent)`;
  if (rank <= n / 2) return "color-mix(in srgb, var(--accent) 10%, transparent)";
  return undefined;
}

/**
 * Countries × chapters (src/lib/theme-content.ts rankMatrix): one row per country that is in the first ten of at least two
 * tables, one column per country table, each cell its position there. Reading across a row shows one country through every
 * chapter at once; reading down a column shows how much of the theme the same few countries hold.
 */
export default function ThemeRankMatrix({ matrix: m, steps = [] }: { matrix: RankMatrix; steps?: ThemeStep[] }) {
  // data-code / data-col let the scrollytelling steps (ThemeScrolly) pick out rows and chapters.
  const table = <div className="matrix-scroll">
      <table className="matrix-table">
        <thead><tr>
          <th scope="col" className="matrix-corner">Country</th>
          {m.columns.map((c) => <th key={c.ranking.id} scope="col" data-col={c.ranking.id}>
            <Link href={`/ranking/${c.ranking.id}`}>{c.label}</Link>
            <span>#1 = {c.ranking.order === "asc" ? "lowest" : "highest"}{c.worse ? " · higher is worse" : ""} · {c.n}</span>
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
    <p className="muted">Each row is a country in the first ten of at least two tables; each cell is its position in that table. Darker means nearer #1. “#1” follows each table’s own order, so in a column marked “higher is worse” it is the worst result, not the best.</p>
    {steps.length ? <ThemeScrolly steps={steps}>{table}</ThemeScrolly> : table}
    <p className="comparison-note">“—”: not listed in that table, which can mean the source does not cover the country. Positions come from different sources and periods; the matrix does not add them into an overall score.</p>
  </section>;
}
