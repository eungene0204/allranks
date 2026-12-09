import "server-only";
import { formatValue, ranked } from "./format";
import { gridPosterUrls, posterUrl } from "./poster-spec";
import { isOrdinal, rankingHeadline, storyBars } from "./story";
import type { Ranking, RankingCardData } from "./types";

/** Format previews before crossing the server/client boundary. `poster` defaults to the ranking's own design;
 *  toRankingCards gives every card a poster chosen for the whole list so neighbouring cards differ. */
export function toRankingCard(ranking: Ranking, poster = posterUrl(ranking, undefined, true)): RankingCardData {
  const { id, title, icon, category, year, editionYear, scope, entityType, updatedAt } = ranking;
  const bars = storyBars(ranking, 3);
  return {
    id, title, icon, category, year, editionYear, scope, entityType, updatedAt,
    entryCount: ranking.items.length,
    ...(rankingHeadline(ranking) !== ranking.title ? { headline: rankingHeadline(ranking) } : {}),
    ...(poster ? { poster } : {}),
    // Same bars and highlight as the page chart (storyBars): the headline's entry in the accent, the rest grey.
    top: ranked(ranking).slice(0, 3).map(({ name, rank, flag, logo, value }, i) => ({
      name, rank, flag, logo, formatted: isOrdinal(ranking) ? "" : formatValue(ranking, value), pct: bars[i]?.pct ?? null, hl: bars[i]?.hl ?? false,
    })),
  };
}

/** Cards for a list shown together: every card gets a chart poster whose design and chart are chosen for the list. */
export function toRankingCards(rankings: Ranking[]): RankingCardData[] {
  const posters = gridPosterUrls(rankings);
  return rankings.map((r) => toRankingCard(r, posters.get(r.id)));
}
