import TipLayer from "./TipLayer";
import { rankingStory } from "@/lib/story";
import { pickViz } from "@/lib/viz";
import type { Ranking } from "@/lib/types";
import Bars, { barsDraw } from "./viz/Bars";
import Bubbles from "./viz/Bubbles";
import Diverging from "./viz/Diverging";
import Histogram from "./viz/Histogram";
import DotDistribution from "./viz/DotDistribution";
import Podium from "./viz/Podium";
import RankingMap from "./RankingMap";
import Regions from "./viz/Regions";
import Scatter from "./viz/Scatter";
import Strip from "./viz/Strip";
import Treemap from "./viz/Treemap";
import Waffle from "./viz/Waffle";

/** The picture at the top of a ranking page. Which one is chosen by `pickViz` (src/lib/viz.ts); see .claude/skills/ranking-viz. */
export default function RankingViz({ ranking }: { ranking: Ranking }) {
  if (ranking.unit === "rank position") return null;
  return (
    <>
      <Picture ranking={ranking} />
      <TipLayer />
    </>
  );
}

const FOCUS_AWARE = new Set(["map", "treemap", "bars", "waffle", "strip", "histogram", "podium"]);
/** True when the hero chart is drawn and colours the headline's entries by name (the regions bar colours a region instead) (so a caption may say they are highlighted). */
export const vizHighlightsFocus = (ranking: Ranking) => {
  const kind = pickViz(ranking) ?? "";
  // "Highlighted: X" only under a chart that is drawn: Bars draws nothing for rank-valued lists.
  return ranking.unit !== "rank position" && FOCUS_AWARE.has(kind) && (kind !== "bars" || barsDraw(ranking));
};

// Every chart colours only the entries the page headline is about (rankingStory().focus); the rest stay grey.
function Picture({ ranking }: { ranking: Ranking }) {
  const { focus } = rankingStory(ranking);
  switch (pickViz(ranking)) {
    case "map": return <RankingMap ranking={ranking} focus={focus} />;
    case "treemap": return <Treemap ranking={ranking} focus={focus} />;
    case "regions": return <Regions ranking={ranking} focus={focus} />;
    case "bars": return <Bars ranking={ranking} focus={focus} />;
    case "waffle": return <Waffle ranking={ranking} focus={focus} />;
    case "strip": return <Strip ranking={ranking} focus={focus} />;
    case "histogram": return <Histogram ranking={ranking} focus={focus} />;
    case "dots": return <DotDistribution ranking={ranking} />;
    case "scatter": return <Scatter ranking={ranking} />;
    case "diverging": return <Diverging ranking={ranking} />;
    case "bubbles": return <Bubbles ranking={ranking} />;
    case "podium": return <Podium ranking={ranking} focus={focus} />;
    default: return null;
  }
}
