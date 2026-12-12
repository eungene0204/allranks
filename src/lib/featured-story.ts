import "server-only";
import { countryInText } from "./insight-engine";
import { columnDay } from "./columns";
import { flagEmoji, formatValue } from "./format";
import { rankingInsightList } from "./story";
import { publishedThemes, themeContent, themeRankings } from "./theme-content";
import { themeProfile, type ThemeProfile } from "./theme-scrolly";
import type { Theme } from "./themes";
import type { Ranking } from "./types";

// The home page's featured story: one theme series, told so that the question and the chart are about the same thing.
//   profile — the theme's short question ("Does living in a richer country mean paying more for everything?") over two
//             countries' positions in a few of the theme's own tables, and the one gap that breaks the pattern, all read off
//             the theme's rank matrix (src/lib/theme-scrolly.ts themeProfile).
//   share   — when a theme has no such profile: its most striking share (one country holds 30% or more of a listed total,
//             src/lib/insight-engine.ts "leader-share") drawn as one bar, the question asked about that ranking.
// Qualifying themes rotate by day (Seoul date, the same clock as the columns).

type Base = { theme: Theme; chapters: number };
export type FeaturedProfile = Base & { kind: "profile"; question: string; profile: ThemeProfile };
export type FeaturedShare = Base & {
  kind: "share";
  ranking: Ranking;
  leader: { name: string; flag: string; code?: string };
  /** 0–1, of the listed total: the sum of the ranking's own rows, not the source's wider total. */
  share: number;
  /** Entries summed into the listed total. */
  listed: number;
  /** The finding's sentence: "The United States accounts for 77% of recorded AI computing power". */
  text: string;
  /** "Yet China leads on AI supercomputers: 188 to 105." when the theme's leader flip is about the same leader. */
  turn?: string;
};
export type FeaturedStory = FeaturedProfile | FeaturedShare;

function shareCandidate(theme: Theme): FeaturedShare | undefined {
  let best: FeaturedShare | undefined;
  for (const r of themeRankings(theme)) {
    const i = rankingInsightList(r).find((x) => x.kind === "leader-share");
    const share = i?.metrics.share;
    if (!i || share === undefined || (best && best.share >= share)) continue;
    const top = r.items.find((x) => x.name === i.focus[0]);
    if (!top) continue;
    best = { kind: "share", theme, ranking: r, leader: { name: top.name, flag: top.country ? flagEmoji(top.country) : "", code: top.country },
      share, listed: r.items.length, text: i.text, chapters: themeRankings(theme).length };
  }
  if (!best) return undefined;
  const flip = themeContent(theme).flip;
  if (flip && flip.y.code === best.leader.code && (flip.b.id === best.ranking.id)) {
    best.turn = `Yet ${countryInText(flip.x.name)} leads on ${flip.measureA}: ${formatValue(flip.a, flip.barsA[0].value)} to ${formatValue(flip.a, flip.barsA[1].value)}.`;
  }
  return best;
}

function candidate(theme: Theme): FeaturedStory | undefined {
  const matrix = themeContent(theme).matrix;
  const profile = theme.hook && matrix ? themeProfile(matrix) : undefined;
  if (profile && theme.hook) return { kind: "profile", theme, question: theme.hook, profile, chapters: themeRankings(theme).length };
  return shareCandidate(theme);
}

/** Today's featured theme story, or undefined when no theme has a profile or a leader-share finding. */
export function featuredStory(day = columnDay()): FeaturedStory | undefined {
  const all = publishedThemes().map(candidate).filter((x): x is FeaturedStory => Boolean(x));
  if (!all.length) return undefined;
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return all[n % all.length];
}

/** Every theme's featured story, for the checks and the design-system catalogue. */
export const featuredStories = () => publishedThemes().map(candidate).filter((x): x is FeaturedStory => Boolean(x));
