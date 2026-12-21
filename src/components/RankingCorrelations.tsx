import Link from "next/link";
import MoreCorrelations from "@/components/MoreCorrelations";
import { allRankings, countryInfo } from "@/lib/data";
import { rankingCorrelations } from "@/lib/ranking-correlations";
import { confounderNote, recommendedComparisons } from "@/lib/comparison-score";
import type { Ranking } from "@/lib/types";

export default function RankingCorrelations({ ranking: r }: { ranking: Ranking }) {
  const all = allRankings();
  const byId = new Map(all.map((x) => [x.id, x]));
  const comparisons = recommendedComparisons(r, rankingCorrelations(r, all), (id) => byId.get(id));
  // No eligible pair: say nothing rather than a paragraph explaining why there is nothing (requirement: no filler sections).
  if (!comparisons.length) return null;
  return <section className="ranking-reading ranking-correlations" aria-labelledby="correlations-title">
    <h2 id="correlations-title">Same countries in other rankings</h2>
    <p>Do the same countries appear near the top of other rankings? These calculations use AllRanks’ published stored snapshots, rather than a new audit of the original observations.</p>
    {comparisons.length ? <>
      <p>Spearman’s ρ compares positions within the common sample. A positive association means countries near the top here tend to be near the top of the paired ranking; a negative one, near the bottom. Values near zero indicate little monotonic association. First place follows each table’s sorting direction and does not necessarily mean a better outcome.</p>
      <p>{comparisons.length} eligible comparisons. The first are the ones most worth reading, not simply the highest ρ: a strong association that economy size, population or income already explains says little new. Weak associations are included; scatter plots are shown for the first three comparisons.</p>
      <div className="correlation-grid correlation-grid-plots">{comparisons.slice(0, 3).map(({ ranking: other, rho, count, leftTotal, rightTotal, points, relation, confounder, score, criteria }, index) => {
        const note = confounderNote(rho, confounder);
        const strength = Math.abs(rho) >= 0.7 ? "strong" : Math.abs(rho) >= 0.4 ? "moderate" : "weak";
        const coordinate = (rank: number) => 28 + (rank - 1) / (count - 1) * 224;
        return <article className="correlation-card" key={other.id}>
          <div>
            <h3><Link href={`/ranking/${other.id}`} prefetch={false} data-track="comparison" data-position={index + 1} data-score={score.toFixed(3)} data-c-semantic={criteria.semantic.toFixed(2)} data-c-novelty={criteria.novelty.toFixed(2)} data-c-statistical={criteria.statistical.toFixed(2)} data-c-comparability={criteria.comparability.toFixed(2)} data-c-visual={criteria.visual.toFixed(2)}>{other.title}</Link></h3>
            <p><strong>ρ = {rho.toFixed(2)} · {count} paired countries/territories</strong></p>
            <p>{Math.abs(rho) < 0.1 ? "Little association in this sample." : `${strength.charAt(0).toUpperCase()}${strength.slice(1)} ${rho > 0 ? "positive" : "negative"} association.`}</p>
            {relation && <p className="comparison-note">Why compare: {relation}.</p>}
            {note && <p className="comparison-note">{note}</p>}
          </div>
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
        <p>All qualifying published country rankings are included, across categories. They are ordered by a recommendation score that weighs five things: how closely the two subjects are related (30%), how much of the association survives once a common factor is held fixed (25%), the strength of ρ given the sample size (20%), how comparable the two tables are — coverage and the same basis, totals with totals or ratios with ratios (15%) — and how readable the scatter plot is (10%). The common factors are economy size (GDP), population and income level (GDP per person); “holding it fixed” is a partial Spearman ρ on the countries all three tables list, whose periods may differ. Series that are near-copies of each other (|ρ| ≥ 0.95 between them) are not shown side by side. The weights are initial values and may be adjusted. These are descriptive comparisons, with no significance test or causal claim. Searching many pairs can produce apparently strong associations by chance. Coverage selection, common denominators, overlapping indicator definitions and regional differences can also produce associations. A matching snapshot label does not guarantee identical observation dates or methods.</p>
        <p>Rank association does not measure the size of value differences, predict change over time, or describe individuals within a country. Consult both tables’ source notes before interpreting the relationship.</p>
      </details>
    </> : null}
  </section>;
}
