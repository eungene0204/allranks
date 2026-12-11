import "server-only";
import { countryInText } from "./insight-engine";
import { columnDay } from "./columns";
import { flagEmoji, formatValue } from "./format";
import { rankingInsightList } from "./story";
import { publishedThemes, themeContent, themeRankings } from "./theme-content";
import type { Theme } from "./themes";
import type { Ranking } from "./types";

// The home page's featured story: one theme series told through its most striking share. A theme qualifies when one of its
// rankings has a "leader-share" finding (one country holds 30% or more of a listed total, src/lib/insight-engine.ts); the
// strongest such finding is drawn as one wide bar, leader against everyone else. Qualifying themes rotate by day (Seoul date,
// the same clock as the columns), so the front page leads with a different series on different days.

export type FeaturedStory = {
  theme: Theme;
  ranking: Ranking;
  leader: { name: string; flag: string; code?: string };
  /** 0–1 */
  share: number;
  /** The finding's sentence: "The United States accounts for 77% of recorded AI computing power". */
  text: string;
  /** "Yet China leads on AI supercomputers: 188 to 105." when the theme's leader flip is about the same leader. */
  turn?: string;
  chapters: number;
};

function candidate(theme: Theme): FeaturedStory | undefined {
  let best: FeaturedStory | undefined;
  for (const r of themeRankings(theme)) {
    const i = rankingInsightList(r).find((x) => x.kind === "leader-share");
    const share = i?.metrics.share;
    if (!i || share === undefined || (best && best.share >= share)) continue;
    const top = r.items.find((x) => x.name === i.focus[0]);
    if (!top) continue;
    best = { theme, ranking: r, leader: { name: top.name, flag: top.country ? flagEmoji(top.country) : "", code: top.country },
      share, text: i.text, chapters: themeRankings(theme).length };
  }
  if (!best) return undefined;
  const flip = themeContent(theme).flip;
  if (flip && flip.y.code === best.leader.code && (flip.b.id === best.ranking.id)) {
    best.turn = `Yet ${countryInText(flip.x.name)} leads on ${flip.measureA}: ${formatValue(flip.a, flip.barsA[0].value)} to ${formatValue(flip.a, flip.barsA[1].value)}.`;
  }
  return best;
}

/** Today's featured theme story, or undefined when no theme has a leader-share finding. */
export function featuredStory(day = columnDay()): FeaturedStory | undefined {
  const all = publishedThemes().map(candidate).filter((x): x is FeaturedStory => Boolean(x));
  if (!all.length) return undefined;
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return all[n % all.length];
}
