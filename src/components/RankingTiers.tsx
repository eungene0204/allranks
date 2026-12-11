import { ranked } from "@/lib/format";
import { rankingEntity } from "@/lib/entity";
import { skewScale } from "@/lib/scale";
import { rankingTiers, type Tier } from "@/lib/tiers";
import type { Ranking } from "@/lib/types";

const W = 640, PAD = 16, H = 96;

/** Every entry as a dot on one axis, the first and last ten highlighted, with each group's median marked. */
function GapStrip({ r, top, bottom }: { r: Ranking; top: Tier; bottom: Tier }) {
  const rows = ranked(r);
  const values = rows.map((row) => row.value);
  // Skewed values (one entry over 50× the median) collapse on a linear axis: src/lib/scale.ts skewScale turns it logarithmic.
  const scale = skewScale(values);
  const log = scale.log;
  const t = (v: number) => scale.pos(v);
  const x = (v: number) => PAD + t(v) * (W - 2 * PAD);
  const topSet = new Set(top.names), bottomSet = new Set(bottom.names);
  const y = 44;
  return <svg className="tiers-strip" viewBox={`0 0 ${W} ${H}`} role="img"
    aria-label={`All ${rows.length} entries on one ${log ? "logarithmic " : ""}axis. ${top.label} median ${top.formatted}; ${bottom.label} median ${bottom.formatted}.`}>
    <line x1={PAD} x2={W - PAD} y1={y} y2={y} stroke="currentColor" opacity=".2" />
    {rows.map((row) => {
      const hl = topSet.has(row.name) ? "top" : bottomSet.has(row.name) ? "bottom" : "";
      return <circle key={row.name} data-country={row.country} cx={x(row.value)} cy={y} r={hl ? 5 : 3.5} className={hl ? `tiers-dot-${hl}` : "tiers-dot"}>
        <title>{`#${row.rank} ${row.name}`}</title>
      </circle>;
    })}
    {[top, bottom].map((g, i) => {
      const cx = x(g.median);
      const anchor = cx < W * 0.2 ? "start" : cx > W * 0.8 ? "end" : "middle";
      return <g key={g.label} className={i === 0 ? "tiers-median-top" : "tiers-median-bottom"}>
        <line x1={cx} x2={cx} y1={i === 0 ? 18 : y + 8} y2={i === 0 ? y - 8 : y + 26} strokeWidth="2" stroke="currentColor" />
        <text x={cx} y={i === 0 ? 13 : y + 40} textAnchor={anchor} fontSize="12" fontWeight="600" fill="currentColor">{g.label} median {g.formatted}</text>
      </g>;
    })}
    {/* The axis note sits on the side away from the bottom-median label, which shares its line. */}
    <text x={x(bottom.median) < W / 2 ? W - PAD : PAD} textAnchor={x(bottom.median) < W / 2 ? "end" : "start"} y={H - 2} fontSize="10" opacity=".6" fill="currentColor">{log ? "Log scale · " : ""}{r.order === "asc" ? "lower ranks first" : "higher ranks first"}</text>
  </svg>;
}

function RegionBar({ tier, size }: { tier: Tier; size: number }) {
  const lead = Math.max(...tier.regions.filter((x) => x.region !== "Other").map((x) => x.count), 0);
  return <div className="tiers-region-row">
    <span className="tiers-region-label">{tier.label}</span>
    <div className="tiers-region-bar" role="img" aria-label={`${tier.label} by region: ${tier.regions.map((x) => `${x.region} ${x.count}`).join(", ")}`}>
      {tier.regions.map((x) => <span key={x.region} className={x.count === lead && x.region !== "Other" ? "lead" : undefined}
        style={{ flexGrow: x.count, flexBasis: 0 }} title={`${x.region}: ${x.count} of ${size}`}>
        {x.count / size >= 0.2 ? `${x.region} ${x.count}` : x.count}
      </span>)}
    </div>
  </div>;
}

/** "Top vs bottom": how far apart the two ends of the table are, and where each end sits. */
export default function RankingTiers({ ranking: r, exclude = [] }: { ranking: Ranking; exclude?: string[] }) {
  const p = rankingTiers(r);
  if (!p) return null;
  return <section className="ranking-tiers" aria-labelledby="tiers-title">
    <h2 id="tiers-title">Top vs bottom</h2>
    {/* A sentence Key Takeaways already printed is not repeated here (requirement: no repeated findings). */}
    {(() => { const gap = exclude.some((t) => t.startsWith(p.gap.replace(/\.$/, ""))) ? "" : p.gap; return (gap || p.geography) && <p className="tiers-lede">{gap} {p.geography}</p>; })()}
    <GapStrip r={r} top={p.top} bottom={p.bottom} />
    <div className="tiers-regions">
      <RegionBar tier={p.top} size={p.size} />
      <RegionBar tier={p.bottom} size={p.size} />
    </div>
    <p className="comparison-note">Medians of the first and last {p.size} of {p.total} listed {rankingEntity(r).many}, from the table below. Regions are continents from AllRanks’ country list. First place follows the table’s sort order, which is not always the better outcome, and position alone does not explain why a country is there.</p>
  </section>;
}
