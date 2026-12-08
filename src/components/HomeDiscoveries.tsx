import Link from "next/link";
import type { Ranking } from "@/lib/types";
import type { Insight, InsightKind } from "@/lib/insight-engine";
import { rankingDiscoveries } from "@/lib/story";
import { latestHomeRankings, allLatestRankings, isPopularRanking } from "@/lib/home-rankings";
import { rankingHistoryStory, supportsHistory } from "@/lib/ranking-history";
import { featuredCrossInsights } from "@/lib/cross-insights";
import { poolCrossInsights } from "@/components/CrossInsights";
import { FigureMark } from "@/components/FigureMark";

type Pick = { ranking: Ranking; insight: Insight };

/** Kinds that read as the same sentence on a home list: three "N times" lines are one idea, whatever the comparison. */
const FAMILY: Partial<Record<InsightKind, string>> = {
  "leader-gap": "multiple", spread: "multiple", "median-multiple": "multiple",
  "leader-share": "share", concentration: "share",
  "country-concentration": "where", "regional-cluster": "where",
  "shared-top": "count", binary: "count", "sign-split": "count",
  "median-gap": "gap", "near-tie": "gap",
  "lead-change": "rank", "lead-held": "rank", climber: "rank", faller: "rank", turnover: "rank",
  "median-trend": "level", convergence: "level", divergence: "level", "turning-point": "level",
};
const family = (i: Insight) => FAMILY[i.kind] ?? i.kind;

/** One finding per ranking, strongest first, but each line a different family ("N times", "N% of the total", "N of 10 in Europe"):
 *  a ranking may give up its best finding for a weaker one of an unused family. With `strict`, fewer lines rather than a repeat;
 *  otherwise repeats fill the list once the families run out. */
function varied(candidates: Pick[], limit: number, strict = false): Pick[] {
  const sorted = [...candidates].sort((a, b) => b.insight.score - a.insight.score);
  const out: Pick[] = [];
  const pass = (ok: (x: Pick) => boolean) => {
    for (const x of sorted) if (out.length < limit && !out.some((o) => o.ranking.id === x.ranking.id) && ok(x)) out.push(x);
  };
  pass((x) => !out.some((o) => family(o.insight) === family(x.insight)));
  if (strict) return out;
  pass((x) => !out.some((o) => o.insight.kind === x.insight.kind));
  pass(() => true);
  return out;
}

function FindingList({ rows, period }: { rows: Pick[]; period: (r: Pick) => string }) {
  return (
    <ol className="home-finding-list">
      {rows.map((x) => (
        <li key={x.ranking.id}>
          {x.insight.figure && <FigureMark className="home-finding-figure" figure={x.insight.figure} />}
          <span><Link href={`/ranking/${x.ranking.id}`}>{x.insight.text}</Link><span className="muted"> · {x.ranking.short ?? x.ranking.title}, {period(x)}</span></span>
        </li>
      ))}
    </ol>
  );
}

/** "Inside the newest rankings": findings beyond the headline in the newest rankings (the headline is already on the card). */
export function LatestDiscoveries({ rankings }: { rankings: Ranking[] }) {
  // Lists of 20+ entries: "3.6 times the median" of ten entries is too thin to call a discovery. Many new lists (benchmarks,
  // charts of songs) have no finding beyond the headline, so walk newest-first until 12 rankings do: a pool of three gives no choice.
  const candidates: Pick[] = [];
  let found = 0;
  for (const ranking of new Map([...latestHomeRankings(rankings), ...allLatestRankings(rankings)].map((r) => [r.id, r])).values()) {
    if (found >= 12) break;
    if (ranking.items.length < 20) continue;
    const insights = rankingDiscoveries(ranking, 3);
    if (insights.length) found++;
    for (const insight of insights) candidates.push({ ranking, insight });
  }
  const rows = varied(candidates, 4, true);
  if (rows.length < 2) return null;
  return (
    <section className="home-findings" aria-labelledby="home-discoveries-title">
      <div className="reading-guides-heading columns-heading"><h2 id="home-discoveries-title">Inside the newest rankings</h2><Link href="/latest">Latest rankings →</Link></div>
      <p className="muted">One fact from each of the newest rankings that its headline does not already say, each a different kind of comparison.</p>
      <FindingList rows={rows} period={(x) => String(x.ranking.asOf ?? x.ranking.year)} />
    </section>
  );
}

/** Historical changes: the strongest change-over-time finding among popular rankings with an annual source series. Streams. */
export async function HistoricalChanges({ rankings }: { rankings: Ranking[] }) {
  const pool = rankings.filter((r) => isPopularRanking(r.id) && supportsHistory(r)).slice(0, 12);
  const stories = await Promise.all(pool.map(async (ranking) => ({ ranking, story: await rankingHistoryStory(ranking) })));
  const span = new Map(stories.map((x) => [x.ranking.id, x.story ? `${x.story.from}–${x.story.to}` : ""]));
  const rows = varied(stories.flatMap(({ ranking, story }) => (story?.insights ?? []).slice(0, 3).map((insight) => ({ ranking, insight }))), 4);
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
            <FigureMark className="home-finding-figure" figure={{ value: `#${x.metrics.rb}`, caption: "", label: `expected ~#${x.metrics.expected}` }} />
            <span>{x.text}. <span className="muted"><Link href={`/ranking/${x.a.id}`}>{x.a.short ?? x.a.title}</Link> ({x.periods[0]}) · <Link href={`/ranking/${x.b.id}`}>{x.b.short ?? x.b.title}</Link> ({x.periods[1]})</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}
