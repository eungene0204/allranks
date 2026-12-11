import type { NarrativeArc, StoryBeat } from "@/lib/narrative";
import type { Ranking } from "@/lib/types";
import { Bridge, ExplainerBlock } from "./RankingNarrative";
import { StoryContext, StoryDiscoveries } from "./RankingStory";
import RankingDivergence from "./RankingDivergence";
import RankingTiers from "./RankingTiers";

/** One beat of the ranking story (src/lib/narrative.ts): an explainer section, or a chart section with the bridge that leads in. */
export default function RankingStoryBeat({ ranking: r, beat, arc, bridge = true }: { ranking: Ranking; beat: StoryBeat; arc: NarrativeArc; bridge?: boolean }) {
  if (beat.section) return <ExplainerBlock section={beat.section} exclude={arc.shown} />;
  const b = bridge ? arc.bridges : {};
  switch (beat.key) {
    case "tiers": return <><Bridge text={b.contrast} /><RankingTiers ranking={r} exclude={arc.shown} /></>;
    case "divergence": return <><Bridge text={b.revelation} /><RankingDivergence ranking={r} /></>;
    case "discoveries": return <><Bridge text={b.discovery} /><StoryDiscoveries ranking={r} exclude={arc.shown} /></>;
    case "context": return <StoryContext ranking={r} bridge={b.context} />;
    default: return null;
  }
}
