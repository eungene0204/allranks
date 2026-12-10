import TipLayer from "./TipLayer";
import HeroTabs from "./HeroTabs";
import { formatValue, ranked } from "@/lib/format";
import { isCountryList, rankingEntity } from "@/lib/entity";
import { rankingInsightList, rankingStory } from "@/lib/story";
import { isOrdinal, pickViz, VIZ_LABEL, VIZ_OVERRIDES, type VizKind } from "@/lib/viz";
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

/**
 * The picture at the top of a ranking page. The chart `pickViz` chooses (src/lib/viz.ts; see .claude/skills/ranking-viz) comes
 * first; the other views that read truthfully for the same rows follow as tabs (`heroViews`). A list with no chart gets no tabs.
 */
export default function RankingViz({ ranking }: { ranking: Ranking }) {
  const views = heroViews(ranking);
  if (!views.length) return null;
  const { focus } = rankingStory(ranking);
  return (
    <>
      {views.length === 1 ? <View ranking={ranking} view={views[0].view} focus={focus} /> : (
        <HeroTabs labels={views.map((v) => v.label)}>
          {views.map((v) => <View key={v.view} ranking={ranking} view={v.view} focus={focus} />)}
        </HeroTabs>
      )}
      <TipLayer />
    </>
  );
}

/**
 * The chart the page opens with. `pickViz` (src/lib/viz.ts) picks by the kind of number; a list read as an order opens on bars
 * from zero instead of a map, because bars give exact positions and values. The map stays first only where the headline is itself
 * about place ("7 of the top 10 are in Europe") or a hand-picked override says so, and stays one tab away otherwise (heroViews).
 */
export function heroKind(r: Ranking): VizKind | null {
  const kind = pickViz(r);
  if (kind !== "map" || VIZ_OVERRIDES[r.id] || !barsDraw(r)) return kind;
  const [best] = rankingInsightList(r);
  if (best?.kind === "regional-cluster") return kind;
  // The bars show the top 15: the entries the headline names must be among them.
  const shown = new Set(ranked(r).slice(0, 15).map((x) => x.name));
  return (best?.focus ?? []).every((name) => shown.has(name)) ? "bars" : kind;
}

type HeroView = "chart" | "bars" | "map" | "table";
const SHORT_LABEL: Partial<Record<VizKind, string>> = { map: "Map", bars: "Bars", podium: "Top three" };

/**
 * Views for the hero tabs, the chosen chart first. Each extra view is offered only when it is honest for these rows:
 *   bars   a length from zero (not for positions, negatives or yes/no: `barsDraw`), when the chart is not already bars or a podium
 *   map    one row per country with an amount or level (not positions), when the chart is not already the map
 *   table  the top 10 as numbers, always (with a link to the full table)
 */
export function heroViews(r: Ranking): { view: HeroView; label: string }[] {
  if (r.unit === "rank position") return [];
  const kind = heroKind(r);
  if (!kind || (kind === "bars" && !barsDraw(r))) return [];
  const views: { view: HeroView; label: string }[] = [{ view: "chart", label: SHORT_LABEL[kind] ?? VIZ_LABEL[kind] }];
  if (kind !== "bars" && kind !== "podium" && barsDraw(r)) views.push({ view: "bars", label: "Bars" });
  if (kind !== "map" && isCountryList(r) && !isOrdinal(r) && r.items.length >= 10) views.push({ view: "map", label: "Map" });
  views.push({ view: "table", label: "Table" });
  return views;
}

function View({ ranking, view, focus }: { ranking: Ranking; view: HeroView; focus: string[] }) {
  if (view === "bars") return <Bars ranking={ranking} focus={focus} />;
  if (view === "map") return <RankingMap ranking={ranking} focus={focus} />;
  if (view === "table") return <TopTable ranking={ranking} />;
  return <Picture ranking={ranking} />;
}

/** The top 10 as plain numbers, in the table's format, with the headline's entries in bold. */
function TopTable({ ranking: r }: { ranking: Ranking }) {
  const { focus } = rankingStory(r);
  const rows = ranked(r).slice(0, 10);
  const ordinal = isOrdinal(r);
  return (
    <figure className="viz hero-table">
      <table className="table">
        <caption className="sr-only">Top {rows.length} of {r.title}</caption>
        <thead><tr><th scope="col">#</th><th scope="col">{rankingEntity(r).one[0].toUpperCase() + rankingEntity(r).one.slice(1)}</th>{!ordinal && <th scope="col" className="num">{r.unit}</th>}</tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={`${x.rank}-${x.name}`} className={focus.includes(x.name) ? "hl" : undefined} data-country={x.country || undefined}>
              <td className="num">{x.rank}</td>
              <th scope="row">{isCountryList(r) ? `${x.flag} ` : ""}{x.name}</th>
              {!ordinal && <td className="num">{formatValue(r, x.value)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {r.items.length > rows.length && <figcaption className="viz-cap"><a href="#full-ranking-title">All {r.items.length} {rankingEntity(r).many} in the full table ↓</a></figcaption>}
    </figure>
  );
}

const FOCUS_AWARE = new Set(["map", "treemap", "bars", "waffle", "strip", "histogram", "podium"]);
/** True when the hero chart is drawn and colours the headline's entries by name (the regions bar colours a region instead) (so a caption may say they are highlighted). */
export const vizHighlightsFocus = (ranking: Ranking) => {
  const kind = heroKind(ranking) ?? "";
  // "Highlighted: X" only under a chart that is drawn: Bars draws nothing for rank-valued lists.
  return ranking.unit !== "rank position" && FOCUS_AWARE.has(kind) && (kind !== "bars" || barsDraw(ranking));
};

// Every chart colours only the entries the page headline is about (rankingStory().focus); the rest stay grey.
function Picture({ ranking }: { ranking: Ranking }) {
  const { focus } = rankingStory(ranking);
  switch (heroKind(ranking)) {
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
