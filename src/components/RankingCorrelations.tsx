import Link from "next/link";
import MoreCorrelations from "@/components/MoreCorrelations";
import { allRankings, countryInfo } from "@/lib/data";
import { countryValues, rankingCorrelations } from "@/lib/ranking-correlations";
import { editorialProfile } from "@/lib/editorial-profiles";
import type { Ranking } from "@/lib/types";

export default function RankingCorrelations({ ranking: r }: { ranking: Ranking }) {
  const comparisons = rankingCorrelations(r, allRankings());
  return <section className="ranking-reading ranking-correlations" aria-labelledby="correlations-title">
    <h2 id="correlations-title">How this ranking relates to others</h2>
    <p>Do the same countries appear near the top of other rankings? These calculations use AllRanks’ published stored snapshots, rather than a new audit of the original observations.</p>
    {comparisons.length ? <>
      <p>Spearman’s ρ compares positions within the common sample. Positive values mean similar positions; negative values mean reversed positions. Values near zero indicate little monotonic association. First place follows each table’s sorting direction and does not necessarily mean a better outcome.</p>
      <p>{comparisons.length} eligible comparisons, ordered by the absolute strength of their observed association. Weak associations are included; scatter plots are shown for the first three comparisons.</p>
      <div className="correlation-grid">{comparisons.slice(0, 3).map(({ ranking: other, rho, count, leftTotal, rightTotal, points }, index) => {
        const strength = Math.abs(rho) >= 0.7 ? "strong" : Math.abs(rho) >= 0.4 ? "moderate" : "weak";
        const coordinate = (rank: number) => 28 + (rank - 1) / (count - 1) * 224;
        return <article className="correlation-card" key={other.id}>
          <h3><Link href={`/ranking/${other.id}`} prefetch={false}>{other.title}</Link></h3>
          <p><strong>ρ = {rho.toFixed(2)} · {count} paired countries/territories</strong></p>
          <p>{Math.abs(rho) < 0.1 ? "There is little monotonic association in this sample." : `The sample shows a ${strength} ${rho > 0 ? "positive" : "negative"} association: countries near the top of this ranking tend to appear ${rho > 0 ? "near the top" : "near the bottom"} of the paired ranking.`}</p>
          {index < 3 && <svg viewBox="0 0 280 288" role="img" aria-label={`Rank scatter plot comparing ${r.title} with ${other.title}, Spearman rho ${rho.toFixed(2)}, ${count} observations`}>
            <path d="M28 28V252H252" fill="none" stroke="currentColor" opacity=".4" />
            <text x="28" y="18" fontSize="10">Paired ranking: #1 at top</text>
            <text x="28" y="275" fontSize="10">This ranking: #1 at left → #{count}</text>
            {points.map((point) => <circle key={point.code} cx={coordinate(point.x)} cy={coordinate(point.y)} r="3" fill="currentColor" opacity=".65">
              <title>{`${countryInfo(point.code)?.name ?? point.code}: paired-sample positions ${point.x} / ${point.y}`}</title>
            </circle>)}
          </svg>}
          <p className="comparison-note">Period: {r.asOf ?? r.year}. Matched {count}/{leftTotal} entries here and {count}/{rightTotal} in the paired table. <a href={other.source.url}>Paired source: {other.source.name}</a>.</p>
        </article>;
      })}</div>
      {comparisons.length > 3 && <MoreCorrelations id={r.id} remaining={comparisons.length - 3} period={String(r.asOf ?? r.year)} />}
      <details><summary>Method and interpretation limits</summary>
        <p>We match country codes one to one, require identical stored reference years and month labels, at least 20 common observations, and at least 50% coverage of each table. Missing observations are excluded, never set to zero. Tied values receive average ranks; constant samples have no coefficient.</p>
        <p>All qualifying published country rankings are included, across categories, and ordered by absolute coefficient. These are descriptive comparisons, with no significance test or causal claim. Searching many pairs can produce apparently strong associations by chance. Coverage selection, common denominators, overlapping indicator definitions and regional differences can also produce associations. A matching snapshot label does not guarantee identical observation dates or methods.</p>
        <p>Rank association does not measure the size of value differences, predict change over time, or describe individuals within a country. Consult both tables’ source notes before interpreting the relationship.</p>
      </details>
    </> : <p className="comparison-note">{editorialProfile(r).id === "local-currency"
      ? "No country correlation is calculated: each country reports in its own currency, so the amounts have no common scale to rank across borders."
      : !countryValues(r)
      ? "No country correlation is calculated: this list does not provide at least 20 finite, uniquely identified country observations, or it compares regions, entities or selections. Country labels on cities, institutions and products cannot be treated as country measurements."
      : "No eligible comparison currently has the same stored period, at least 20 common countries, at least 50% coverage of both lists, and variation in both measures. A missing result does not mean there is no relationship."} The interpretation and source notes below describe what this list can support.</p>}
  </section>;
}
