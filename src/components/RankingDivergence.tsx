import Link from "next/link";
import { getRanking } from "@/lib/data";
import { rankingDivergences, type Divergence } from "@/lib/rank-pairs";
import type { Ranking } from "@/lib/types";

type Layout = { W: number; LEFT: number; RIGHT: number; ROW: number; font: number; head: number; chars: number };
// Wide fills a desktop column. Compact is drawn narrower with larger type and shortened names, so that when it
// scales down to a phone's width the labels stay around 12px instead of shrinking to 7px.
const WIDE: Layout = { W: 600, LEFT: 190, RIGHT: 470, ROW: 24, font: 12, head: 11, chars: 40 };
const COMPACT: Layout = { W: 360, LEFT: 132, RIGHT: 228, ROW: 28, font: 14, head: 13, chars: 12 };

const clip = (text: string, n: number) => text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text;

/** Bump chart: left in this table's order, right in the paired table's order; lines show how the order reshuffles. */
function Slope({ d, title, layout: L, className }: { d: Divergence; title: string; layout: Layout; className: string }) {
  const byThere = [...d.rows].sort((a, b) => a.there - b.there || a.name.localeCompare(b.name));
  const rightIndex = new Map(byThere.map((row, i) => [row.code, i]));
  const shifts = d.rows.map((row) => Math.abs(row.here - row.there)).sort((a, b) => b - a);
  const cut = Math.max(3, shifts[Math.min(2, shifts.length - 1)] ?? 0);
  const top = L.head + 22;
  const h = top + d.rows.length * L.ROW;
  const y = (i: number) => top + i * L.ROW;
  const otherName = d.other.short ?? d.other.title;
  return <svg className={`divergence-slope ${className}`} viewBox={`0 0 ${L.W} ${h}`} role="img"
    aria-label={`Positions of ${title}'s first ${d.rows.length} entries in ${d.other.title}, among ${d.count} shared countries`}>
    <text x={L.LEFT} y={L.head + 2} textAnchor="end" fontSize={L.head} fontWeight="600" fill="currentColor">This ranking</text>
    <text x={L.RIGHT} y={L.head + 2} fontSize={L.head} fontWeight="600" fill="currentColor">{clip(otherName, L.chars + 4)}<title>{otherName}</title></text>
    {d.rows.map((row, i) => {
      const j = rightIndex.get(row.code)!;
      const hl = Math.abs(row.here - row.there) >= cut;
      return <g key={row.code} data-country={row.code} className={hl ? "divergence-hl" : "divergence-dim"}>
        <title>{`${row.name}: #${row.here} here (${row.value}), #${row.there} there (${row.otherValue})`}</title>
        <text x={L.LEFT - 8} y={y(i) + L.font / 3} textAnchor="end" fontSize={L.font} fill="currentColor">{`#${row.here} ${clip(row.name, L.chars)}`}</text>
        <line x1={L.LEFT} y1={y(i)} x2={L.RIGHT} y2={y(j)} stroke="currentColor" strokeWidth={hl ? 2.5 : 1.2} />
        <circle cx={L.LEFT} cy={y(i)} r="3.5" fill="currentColor" />
        <circle cx={L.RIGHT} cy={y(j)} r="3.5" fill="currentColor" />
      </g>;
    })}
    {byThere.map((row, j) => <text key={row.code} data-country={row.code} x={L.RIGHT + 8} y={y(j) + L.font / 3} fontSize={L.font} fill="currentColor"
      className={Math.abs(row.here - row.there) >= cut ? "divergence-hl" : "divergence-dim"}>{`#${row.there} ${clip(row.name, L.chars)}`}</text>)}
  </svg>;
}

/** Where a total and its per-person (or other-basis) twin disagree, for curated pairs only. */
export default function RankingDivergence({ ranking: r }: { ranking: Ranking }) {
  const list = rankingDivergences(r, getRanking);
  if (!list.length) return null;
  return <section className="ranking-divergence" aria-labelledby="divergence-title">
    <h2 id="divergence-title">Same countries, different measure</h2>
    {/* Said once for every pair below; each card then lists only its own moves. */}
    <p className="divergence-intro">Each pair below ranks the same countries on two measures. The names under each title are the countries in the top 20 of either table that move furthest. The two measures answer different questions; neither is the “real” ranking.</p>
    {list.map((d) => {
      const [top] = d.biggest;
      return <article key={d.other.id} className="divergence-card">
        <h3>{d.question}: <Link href={`/ranking/${d.other.id}`} prefetch={false}>{d.other.title}</Link></h3>
        {top && <p>{d.biggest.slice(0, 3).map((x) => `${x.name}: #${x.here} here, #${x.there} there`).join(" · ")}</p>}
        <Slope d={d} title={r.title} layout={WIDE} className="divergence-slope-wide" />
        <Slope d={d} title={r.title} layout={COMPACT} className="divergence-slope-compact" />
        <p className="comparison-note">Positions are recounted within the {d.count} countries listed in both tables{d.periods ? ` (this table covers ${d.periods[0]}; ${d.other.title} covers ${d.periods[1]})` : ` for ${r.asOf ?? r.year}`}, so they can differ from the full table. Thicker lines mark the largest moves.</p>
      </article>;
    })}
  </section>;
}
