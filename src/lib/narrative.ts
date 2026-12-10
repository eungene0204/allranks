import "server-only";
import { allRankings, getRanking } from "./data";
import { rankingEntity } from "./entity";
import { rankingGlance } from "./glance";
import { narrativeEdges, nextQuestions, type NarrativeEdge } from "./narrative-graph";
import { rankingDivergences, type Divergence } from "./rank-pairs";
import { rankingDiscoveries, rankingStory } from "./story";
import { rankingTiers, type TierProfile } from "./tiers";
import type { Ranking } from "./types";

// The ranking page as one argument: Hook → Context → Discovery → Contrast → Revelation → Resolution → Next question.
// This module decides which stages have something to say and writes the bridge between consecutive stages from the same
// computed facts the sections print (src/lib/glance.ts, insight-engine.ts, tiers.ts, rank-pairs.ts). A bridge says why the
// next section follows; it never adds a cause or a number the sections do not show. A stage with no data gets no bridge.

export type NarrativeArc = {
  bridges: { context?: string; discovery?: string; contrast?: string; revelation?: string; explore?: string };
  /** "The short version": two or three sentences, one per stage that found something; null when only the headline exists. */
  resolution: string[] | null;
  next: NarrativeEdge[];
};

const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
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

export function rankingNarrative(r: Ranking): NarrativeArc {
  const e = rankingEntity(r);
  const glance = rankingGlance(r);
  const story = rankingStory(r);
  const found = rankingDiscoveries(r);
  const tiers = rankingTiers(r);
  const divergences = rankingDivergences(r, getRanking);
  const bridges: NarrativeArc["bridges"] = {};
  if (glance) bridges.context = `${glance.leader.name} is first at ${glance.leader.value}. A single number has no scale of its own; the middle of the list gives it one.`;
  if (found.length) bridges.discovery = `The headline is one pattern in ${r.items.length} rows. ${found.length === 1 ? "Another one stands" : `${found.length} more stand`} out:`;
  if (tiers) bridges.contrast = contrastBridge(tiers, found.length > 0, e.many);
  const reveal = divergences.map(revelationBridge).find(Boolean);
  if (reveal) bridges.revelation = reveal;
  bridges.explore = `That is what the ${r.items.length} rows say. The tools below let you check it: find any ${e.one}, compare two side by side, or read the full table.`;

  // Resolution: one sentence per stage that found something, in story order, never the same sentence twice.
  const parts = [story.text !== r.title ? story.text : "", found[0]?.text ?? "", tiers?.gap ?? "", reversal(divergences[0])]
    .filter(Boolean).map(sentence);
  const resolution = [...new Set(parts)].slice(0, 3);
  const next = nextQuestions(narrativeEdges(r, allRankings()));
  return { bridges, resolution: resolution.length >= 2 ? resolution : null, next };
}
