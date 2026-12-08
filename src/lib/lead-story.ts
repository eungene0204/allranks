import "server-only";
import { rankingHistoryStory } from "./ranking-history";
import { rankingInsightList, rankingStory, type Story } from "./story";
import type { Ranking } from "./types";

/**
 * The strongest story for a ranking across both engines: the snapshot headline (insight-engine.ts) or, when it scores higher,
 * the change over time (history-insights.ts). Used by the async image and embed routes (posters, share cards, embeds), which can
 * wait for the publisher's annual series; the ranking page shows the same change finding as its lead section under the hook.
 * Pages that list many rankings (home, categories, themes) keep the snapshot headline: they cannot fetch one series per card.
 * `snapshotOnly` (the `?story=snapshot` image URLs) keeps the snapshot headline, for images shown next to that headline as text.
 */
export async function rankingLeadStory(r: Ranking, snapshotOnly = false): Promise<Story & { change: boolean }> {
  const snapshot = rankingStory(r);
  if (snapshotOnly) return { ...snapshot, change: false };
  const best = (await rankingHistoryStory(r))?.insights[0];
  const score = rankingInsightList(r)[0]?.score ?? 0;
  return best && best.score > score ? { text: best.text, focus: best.focus, change: true } : { ...snapshot, change: false };
}
