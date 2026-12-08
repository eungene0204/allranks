import Link from "next/link";
import { getRanking } from "@/lib/data";
import { rankingDivergences, type Divergence } from "@/lib/rank-pairs";
import type { Ranking } from "@/lib/types";

const ROW = 24, LEFT = 190, RIGHT = 470, W = 600;

/** Bump chart: left in this table's order, right in the paired table's order; lines show how the order reshuffles. */
function Slope({ d, title }: { d: Divergence; title: string }) {
  const byThere = [...d.rows].sort((a, b) => a.there - b.there || a.name.localeCompare(b.name));
  const rightIndex = new Map(byThere.map((row, i) => [row.code, i]));
  const shifts = d.rows.map((row) => Math.abs(row.here - row.there)).sort((a, b) => b - a);
  const cut = Math.max(3, shifts[Math.min(2, shifts.length - 1)] ?? 0);
  const h = 34 + d.rows.length * ROW;
  const y = (i: number) => 34 + i * ROW;
  return <svg className="divergence-slope" viewBox={`0 0 ${W} ${h}`} role="img"
    aria-label={`Positions of ${title}'s first ${d.rows.length} entries in ${d.other.title}, among ${d.count} shared countries`}>
    <text x={LEFT} y={14} textAnchor="end" fontSize="11" fontWeight="600" fill="currentColor">This ranking</text>
    <text x={RIGHT} y={14} fontSize="11" fontWeight="600" fill="currentColor">{d.other.short ?? d.other.title}</text>
    {d.rows.map((row, i) => {
      const j = rightIndex.get(row.code)!;
      const hl = Math.abs(row.here - row.there) >= cut;
      return <g key={row.code} className={hl ? "divergence-hl" : "divergence-dim"}>
        <title>{`${row.name}: #${row.here} here (${row.value}), #${row.there} there (${row.otherValue})`}</title>
        <text x={LEFT - 10} y={y(i) + 4} textAnchor="end" fontSize="12" fill="currentColor">{`#${row.here} ${row.name}`}</text>
        <line x1={LEFT} y1={y(i)} x2={RIGHT} y2={y(j)} stroke="currentColor" strokeWidth={hl ? 2.5 : 1.2} />
        <circle cx={LEFT} cy={y(i)} r="3.5" fill="currentColor" />
        <circle cx={RIGHT} cy={y(j)} r="3.5" fill="currentColor" />
      </g>;
    })}
    {byThere.map((row, j) => <text key={row.code} x={RIGHT + 10} y={y(j) + 4} fontSize="12" fill="currentColor"
      className={Math.abs(row.here - row.there) >= cut ? "divergence-hl" : "divergence-dim"}>{`#${row.there} ${row.name}`}</text>)}
  </svg>;
}

/** Where a total and its per-person (or other-basis) twin disagree, for curated pairs only. */
export default function RankingDivergence({ ranking: r }: { ranking: Ranking }) {
  const list = rankingDivergences(r, getRanking);
  if (!list.length) return null;
  return <section className="ranking-divergence" aria-labelledby="divergence-title">
    <h2 id="divergence-title">Same countries, different measure</h2>
    {list.map((d) => {
      const [top] = d.biggest;
      return <article key={d.other.id} className="divergence-card">
        <h3>{d.question}: <Link href={`/ranking/${d.other.id}`} prefetch={false}>{d.other.title}</Link></h3>
        {top && <p>Among countries in the top 20 of either table, the biggest reshuffles are {d.biggest.slice(0, 3).map((x) => `${x.name} (#${x.here} here, #${x.there} there)`).join("; ")}.</p>}
        <Slope d={d} title={r.title} />
        <p className="comparison-note">Positions are recounted within the {d.count} countries listed in both tables for {r.asOf ?? r.year}, so they can differ from the full table. Thicker lines mark the largest moves. The two measures answer different questions; neither is the “real” ranking.</p>
      </article>;
    })}
  </section>;
}
