import { pickViz } from "@/lib/viz";
import RegionBoxes from "./viz/RegionBoxes";
import { profileRanking } from "@/lib/insight-engine";
import { rankingDiscoveries } from "@/lib/story";
import type { Ranking } from "@/lib/types";
import { FigureMark } from "@/components/FigureMark";
import { isCountryList } from "@/lib/entity";

// Sections 3 and 4 of the ranking story (Hook → Hero → Context → Discovery → Exploration → Sources). Each says something the
// previous one did not: Context gives the scale to read the headline against, Discovery lists the other findings the engine
// scored highly. Both are computed from the rows (src/lib/insight-engine.ts) and checked by scripts/insights-check.mts.

/**
 * "In context": the regional box plot for world country lists, unless the hero chart already shows the regional distribution.
 * The median, middle half, range, top-3 share and skew are written out in the explainer's "How wide is the gap?"
 * (src/lib/explainer.ts), so they are not repeated here. `bridge` is the line that leads in, shown only with the chart.
 */
export function StoryContext({ ranking: r, bridge }: { ranking: Ranking; bridge?: string }) {
  const p = profileRanking(r);
  const numeric = (p.kind === "quantity" || p.kind === "level") && p.n >= 5 && p.distinct > 2;
  if (!(numeric && isCountryList(r) && p.n >= 30 && !["strip", "regions", "dots"].includes(pickViz(r) ?? ""))) return null;
  return <>
    {bridge && <p className="story-bridge">{bridge}</p>}
    <section className="ranking-summary story-context" aria-labelledby="ranking-summary-title">
      <h2 id="ranking-summary-title">In context: by region</h2>
      <RegionBoxes ranking={r} rows={p.entries} />
    </section>
  </>;
}

/** "What stands out": findings the headline does not already state, one per fact. Renders nothing when there are none. */
export function StoryDiscoveries({ ranking: r, exclude = [] }: { ranking: Ranking; exclude?: string[] }) {
  // Findings already printed in Key Takeaways (src/lib/takeaways.ts) are not repeated.
  const found = rankingDiscoveries(r).filter((i) => !exclude.some((t) => t.startsWith(i.text)));
  if (!found.length) return null;
  return <section className="story-discoveries" aria-labelledby="discovery-title">
    <h2 id="discovery-title">What stands out</h2>
    <ul>{found.map((i) => <li key={i.kind}>
      {i.figure && <FigureMark className="story-figure" figure={i.figure} />}
      <span>{i.text}.</span>
    </li>)}</ul>
  </section>;
}
