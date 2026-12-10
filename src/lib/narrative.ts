import "server-only";
import { allRankings, countryInfo, getRanking } from "./data";
import { rankingExplainer, type ExplainerSection } from "./explainer";
import { explainerNotes } from "./explainer-notes";
import { rankingEntity } from "./entity";
import { rankingGlance } from "./glance";
import { narrativeEdges, nextQuestions, type NarrativeEdge } from "./narrative-graph";
import { rankingDivergences, type Divergence } from "./rank-pairs";
import { rankingDiscoveries, rankingInsightList, rankingStory } from "./story";
import { keyTakeawayPoints } from "./takeaways";
import { rankingTiers, type TierProfile } from "./tiers";
import type { Ranking } from "./types";

// The ranking page as one argument: Hook → Context → Discovery → Contrast → Revelation → Resolution → Next question.
// This module decides which stages have something to say and writes the bridge between consecutive stages from the same
// computed facts the sections print (src/lib/glance.ts, insight-engine.ts, tiers.ts, rank-pairs.ts). A bridge says why the
// next section follows; it never adds a cause or a number the sections do not show. A stage with no data gets no bridge.

export type NarrativeArc = {
  bridges: { context?: string; discovery?: string; contrast?: string; revelation?: string; explore?: string };
  /** "Key Takeaways": up to three findings, one per stage that found something, then the explainer's hidden findings. */
  takeaways: string[];
  /** The article under Key Takeaways: computed sections (src/lib/explainer.ts) with reviewed context notes merged in. */
  explainer: ExplainerSection[];
  /** Sentences already on the page in Key Takeaways, for sections that must not repeat them. */
  shown: string[];
  next: NarrativeEdge[];
};

const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function revelationBridge(d: Divergence): string | undefined {
  const [x] = d.biggest;
  if (!x || x.here === x.there) return undefined;
  return `A position answers one question. Ask another — ${lower(d.question)} — and the same countries line up differently: ${x.name} goes from #${x.here} to #${x.there}.`;
}

function contrastBridge(t: TierProfile, afterDiscovery: boolean, noun: string): string {
  return afterDiscovery
    ? `Now the contrast at the other end of the table: the last ${t.size} ${noun} against the first ${t.size}.`
    : `The top is half the picture. Here are the first ${t.size} ${noun} against the last ${t.size}.`;
}

function reversal(d: Divergence | undefined): string {
  const x = d?.biggest[0];
  if (!d || !x || x.here === x.there) return "";
  return `The order changes on another measure (${d.other.title}): ${x.name} is #${x.here} here and #${x.there} there`;
}

/** Reviewed notes go where their `position` says, relative to the computed sections' headings. */
function withNotes(r: Ranking, sections: ExplainerSection[]): ExplainerSection[] {
  const notes = explainerNotes(r.id);
  const replaced = new Set(notes.flatMap((n) => n.replaces ?? []));
  const out = sections.filter((s) => !replaced.has(s.heading));
  for (const note of notes) {
    const { position = "first", replaces: _replaces, ...section } = note;
    const geo = out.findIndex((s) => /\b(Holds|Has|Dominates)\b.*\b(Top|First) \d+$|Spread Across Regions/.test(s.heading));
    const at = position === "before-reading" ? out.findIndex((s) => s.heading.startsWith("What This Measure Shows"))
      : position === "after-geography" ? (geo >= 0 ? geo + 1 : 0) : 0;
    out.splice(at < 0 ? out.length : at, 0, section);
  }
  return out;
}

export function rankingNarrative(r: Ranking): NarrativeArc {
  const e = rankingEntity(r);
  const glance = rankingGlance(r);
  const story = rankingStory(r);
  const found = rankingDiscoveries(r);
  const tiers = rankingTiers(r);
  const divergences = rankingDivergences(r, getRanking);
  const bridges: NarrativeArc["bridges"] = {};
  if (glance) bridges.context = `${glance.leader.name} is first at ${glance.leader.value}. A single number has no scale of its own; the middle of the list gives it one.`;

  const reveal = divergences.map(revelationBridge).find(Boolean);
  if (reveal) bridges.revelation = reveal;
  bridges.explore = `That is what the ${r.items.length} rows say. The tools below let you check it: find any ${e.one}, compare two side by side, or read the full table.`;

  // Key Takeaways: one sentence per stage that found something, in story order, never the same sentence twice.
  const parts = [story.text !== r.title ? story.text : "", found[0]?.text ?? "", tiers?.gap ?? "", reversal(divergences[0]), found[1]?.text ?? ""];
  const explainer = withNotes(r, rankingExplainer(r, countryInfo, { tiers, divergences, lookup: getRanking }));
  // The explainer's region sentence would restate a regional finding the engine already made.
  const regional = [rankingInsightList(r)[0], ...found].some((i) => i && (i.kind === "regional-cluster" || i.kind === "country-concentration"));
  const extra = explainer.map((s) => s.takeaway ?? "").filter((t) => !(regional && / of the top 10 are in /.test(t)));
  const takeaways = keyTakeawayPoints([...parts, ...extra]);
  // "What stands out" lists only the findings Key Takeaways did not already state; its bridge counts those.
  const rest = found.filter((i) => !takeaways.some((t) => t.startsWith(i.text)));
  if (rest.length) bridges.discovery = `The headline is one pattern in ${r.items.length} rows. ${rest.length === 1 ? "Another one stands" : `${rest.length} more stand`} out:`;
  if (tiers) bridges.contrast = contrastBridge(tiers, rest.length > 0, e.many);
  const next = nextQuestions(narrativeEdges(r, allRankings()));
  return { bridges, takeaways, shown: takeaways, explainer, next };
}
