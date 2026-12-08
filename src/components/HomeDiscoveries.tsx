import Link from "next/link";
import type { Ranking } from "@/lib/types";
import type { Insight } from "@/lib/insight-engine";
import { rankingDiscoveries } from "@/lib/story";
import { latestHomeRankings, allLatestRankings, isPopularRanking } from "@/lib/home-rankings";
import { rankingHistoryStory, supportsHistory } from "@/lib/ranking-history";
import { featuredCrossInsights } from "@/lib/cross-insights";
import { poolCrossInsights } from "@/components/CrossInsights";

type Pick = { ranking: Ranking; insight: Insight };

/** Best finding per ranking, then the strongest few with no two of the same kind (four "X accounts for N%" lines read as one). */
function varied(rows: Pick[], limit: number): Pick[] {
  const sorted = [...rows].sort((a, b) => b.insight.score - a.insight.score);
  const out: Pick[] = [];
  for (const x of sorted) if (out.length < limit && !out.some((o) => o.insight.kind === x.insight.kind || o.ranking.id === x.ranking.id)) out.push(x);
  for (const x of sorted) if (out.length < limit && !out.some((o) => o.ranking.id === x.ranking.id)) out.push(x);
  return out;
}

function FindingList({ rows, period }: { rows: Pick[]; period: (r: Pick) => string }) {
  return (
    <ol className="home-finding-list">
      {rows.map((x) => (
        <li key={x.ranking.id}>
          {x.insight.figure && <span className="home-finding-figure">{x.insight.figure.value}</span>}
          <span><Link href={`/ranking/${x.ranking.id}`}>{x.insight.text}</Link><span className="muted"> · {x.ranking.short ?? x.ranking.title}, {period(x)}</span></span>
        </li>
      ))}
    </ol>
  );
}

/** Latest discoveries: findings beyond the headline in the newest rankings (the headline is already on the card). */
export function LatestDiscoveries({ rankings }: { rankings: Ranking[] }) {
  // Lists of 20+ entries: "3.6 times the median" of ten entries is too thin to call a discovery.
  const pool = [...new Map([...latestHomeRankings(rankings), ...allLatestRankings(rankings)].map((r) => [r.id, r])).values()].filter((r) => r.items.length >= 20).slice(0, 30);
  const rows = varied(pool.flatMap((ranking) => { const [insight] = rankingDiscoveries(ranking, 1); return insight ? [{ ranking, insight }] : []; }), 4);
  if (rows.length < 2) return null;
  return (
    <section className="home-findings" aria-labelledby="home-discoveries-title">
      <div className="reading-guides-heading columns-heading"><h2 id="home-discoveries-title">Latest discoveries</h2><Link href="/latest">Latest rankings →</Link></div>
      <p className="muted">Findings from this year’s newest rankings that their headlines do not already say.</p>
      <FindingList rows={rows} period={(x) => String(x.ranking.asOf ?? x.ranking.year)} />
    </section>
  );
}

/** Historical changes: the strongest change-over-time finding among popular rankings with an annual source series. Streams. */
export async function HistoricalChanges({ rankings }: { rankings: Ranking[] }) {
  const pool = rankings.filter((r) => isPopularRanking(r.id) && supportsHistory(r)).slice(0, 12);
  const stories = await Promise.all(pool.map(async (ranking) => ({ ranking, story: await rankingHistoryStory(ranking) })));
  const span = new Map(stories.map((x) => [x.ranking.id, x.story ? `${x.story.from}–${x.story.to}` : ""]));
  const rows = varied(stories.flatMap(({ ranking, story }) => (story?.insights[0] ? [{ ranking, insight: story.insights[0] }] : [])), 4);
  if (rows.length < 2) return null;
  return (
    <section className="home-findings" aria-labelledby="home-history-title">
      <div className="reading-guides-heading columns-heading"><h2 id="home-history-title">Historical changes</h2></div>
      <p className="muted">How positions and values moved over the source’s own annual series, compared on the same countries in every year.</p>
      <FindingList rows={rows} period={(x) => span.get(x.ranking.id) ?? ""} />
    </section>
  );
}

/** Unexpected rankings: countries that break a strong pattern between two rankings (src/lib/cross-insights.ts). */
export function UnexpectedRankings({ rankings }: { rankings: Ranking[] }) {
  const picks = featuredCrossInsights(poolCrossInsights(rankings), 3, "pattern-breaker");
  if (!picks.length) return null;
  return (
    <section className="home-findings" aria-labelledby="home-unexpected-title">
      <div className="reading-guides-heading columns-heading"><h2 id="home-unexpected-title">Unexpected rankings</h2></div>
      <p className="muted">Countries far from where a strong pattern between two rankings would place them. “Expected” here means only the position the pattern points to.</p>
      <ol className="home-finding-list">
        {picks.map((x) => (
          <li key={`${x.a.id}-${x.b.id}`}>
            <span className="home-finding-figure">#{x.metrics.rb}</span>
            <span>{x.text}. <span className="muted"><Link href={`/ranking/${x.a.id}`}>{x.a.short ?? x.a.title}</Link> ({x.periods[0]}) · <Link href={`/ranking/${x.b.id}`}>{x.b.short ?? x.b.title}</Link> ({x.periods[1]})</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}
