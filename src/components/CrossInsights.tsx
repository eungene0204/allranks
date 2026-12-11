import Link from "next/link";
import type { Ranking } from "@/lib/types";
import { crossInsights, featuredCrossInsights, measureLabel, type CrossInsight } from "@/lib/cross-insights";
import { isPopularRanking } from "@/lib/home-rankings";
import { THEMES } from "@/lib/themes";
import { RANK_PAIRS } from "@/lib/rank-pair-list";
import { countryInfo } from "@/lib/data";
import { RankScatter } from "@/components/FindingCharts";

/** The editorial pool cross-dataset findings are drawn from: popular, theme and curated-pair rankings (world lists only). */
export function crossInsightPool(rankings: Ranking[]) {
  const editorial = new Set([...THEMES.flatMap((t) => t.rankingIds), ...RANK_PAIRS.flatMap((p) => [p.a, p.b])]);
  return rankings.filter((r) => !r.scope && (isPopularRanking(r.id) || editorial.has(r.id)));
}

let cached: { key: string; all: CrossInsight[] } | undefined;
/** All gated cross-dataset findings for the editorial pool; computed once per data set (the home page uses them twice). */
export function poolCrossInsights(rankings: Ranking[]) {
  const pool = crossInsightPool(rankings);
  const key = pool.map((r) => `${r.id}@${r.updatedAt}`).join();
  if (cached?.key !== key) cached = { key, all: crossInsights(pool, (c) => countryInfo(c)?.name) };
  return cached.all;
}

export default function CrossInsights({ rankings, limit = 3 }: { rankings: Ranking[]; limit?: number }) {
  const picks = featuredCrossInsights(poolCrossInsights(rankings), limit, "association");
  if (!picks.length) return null;
  return (
    <section className="cross-insights" aria-labelledby="cross-insights-title">
      <div className="reading-guides-heading columns-heading">
        <h2 id="cross-insights-title">Read together</h2>
      </div>
      <p className="muted">Patterns that appear only when two rankings are put side by side. Each pair is from the same or adjacent years, covers at least 40 countries and holds in both halves of the sample. An association is not evidence that one measure causes the other.</p>
      <ol className="cross-insight-list">
        {picks.map((x) => (
          <li key={`${x.kind}-${x.a.id}-${x.b.id}`}>
            <p className="cross-insight-text">{x.text}.</p>
            <RankScatter points={x.points} n={x.metrics.n} rho={x.metrics.rho} xLabel={measureLabel(x.a)} yLabel={measureLabel(x.b)} />
            <p className="cross-insight-meta">
              <Link href={`/ranking/${x.a.id}`}>{x.a.title}</Link> ({x.periods[0]}) · <Link href={`/ranking/${x.b.id}`}>{x.b.title}</Link> ({x.periods[1]})
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
