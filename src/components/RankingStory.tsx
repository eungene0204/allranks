import type { ReactNode } from "react";
import { formatValue } from "@/lib/format";
import { pickViz } from "@/lib/viz";
import RegionBoxes from "./viz/RegionBoxes";
import { profileRanking, times } from "@/lib/insight-engine";
import { rankingDiscoveries, rankingInsightList } from "@/lib/story";
import type { Ranking } from "@/lib/types";
import { classifySemantics, semanticReading } from "@/lib/semantics";
import { FigureMark } from "@/components/FigureMark";
import { isCountryList } from "@/lib/entity";

// Sections 3 and 4 of the ranking story (Hook → Hero → Context → Discovery → Exploration → Sources). Each says something the
// previous one did not: Context gives the scale to read the headline against, Discovery lists the other findings the engine
// scored highly. Both are computed from the rows (src/lib/insight-engine.ts) and checked by scripts/insights-check.mts.

/** "In context": the typical value, the middle half and the range, so the headline's number has something to be compared with. */
export function StoryContext({ ranking: r, children }: { ranking: Ranking; children: ReactNode }) {
  const p = profileRanking(r);
  // How to read this kind of number (src/lib/semantics.ts): said once here, instead of generic caveats in several sections.
  const reading = semanticReading(classifySemantics(r));
  // The headline's implication: arithmetic on the same rows (src/lib/insight-engine.ts), never an outside cause.
  const implication = rankingInsightList(r)[0]?.implication;
  const numeric = (p.kind === "quantity" || p.kind === "level") && p.n >= 5 && p.distinct > 2;
  const fmt = (v: number) => formatValue(r, v);
  const [a] = p.entries;
  // The "#1 vs. median" tile only when no headline or Discovery line already compares the leader with the median.
  const shown = [rankingInsightList(r)[0], ...rankingDiscoveries(r)].map((i) => i?.kind);
  const leaderTile = !shown.some((k) => k === "median-multiple" || k === "median-gap");
  // A mean far above the median means a few very large values: say which figure describes a typical entry.
  const skewed = numeric && p.kind === "quantity" && p.median > 0 && p.mean / p.median >= 1.5;
  return <section className="ranking-summary story-context" aria-labelledby="ranking-summary-title">
    <h2 id="ranking-summary-title">In context</h2>
    {children}
    {implication && <p className="story-implication"><strong>What it means:</strong> {implication}.</p>}
    {reading && <p className="story-reading">{reading}</p>}
    {numeric && <dl className="story-stats">
      <div><dt>Median</dt><dd>{fmt(p.median)}</dd><span>half of the {p.n} entries are above, half below</span></div>
      <div><dt>Middle half</dt><dd>{fmt(p.q1)} <small>to</small> {fmt(p.q3)}</dd><span>from the 25th to the 75th percentile</span></div>
      <div><dt>Full range</dt><dd>{fmt(p.min)} <small>to</small> {fmt(p.max)}</dd><span>lowest to highest listed value</span></div>
      {p.top3Share > 0
        ? <div><dt>Top 3 share</dt><dd>{Math.round(p.top3Share * 100)}<small>%</small></dd><span>of the listed total</span></div>
        : leaderTile && p.kind === "quantity" && !p.additive && a.value > 0 && p.median > 0 && <div><dt>#1 vs. median</dt><dd>{times(r.order === "asc" ? p.median / a.value : a.value / p.median)}<small>×</small></dd><span>{a.name}</span></div>}
    </dl>}
    {/* Box plot by region for world country lists, unless the hero chart already shows the regional distribution. */}
    {numeric && isCountryList(r) && p.n >= 30 && !["strip", "regions", "dots"].includes(pickViz(r) ?? "") && <RegionBoxes ranking={r} rows={p.entries} />}
    {skewed && <p className="story-note">The average, {fmt(p.mean)}, is {times(p.mean / p.median)}× the median: a few very large values pull it up, so the median is the better guide to a typical entry.</p>}
  </section>;
}

/** "What stands out": findings the headline does not already state, one per fact. Renders nothing when there are none. */
export function StoryDiscoveries({ ranking: r }: { ranking: Ranking }) {
  const found = rankingDiscoveries(r);
  if (!found.length) return null;
  return <section className="story-discoveries" aria-labelledby="discovery-title">
    <h2 id="discovery-title">What stands out</h2>
    <ul>{found.map((i) => <li key={i.kind}>
      {i.figure && <FigureMark className="story-figure" figure={i.figure} />}
      <span>{i.text}.</span>
    </li>)}</ul>
  </section>;
}
