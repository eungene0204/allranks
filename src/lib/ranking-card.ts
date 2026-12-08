import "server-only";
import { formatValue, ranked } from "./format";
import { posterUrl } from "./poster-spec";
import { rankingHeadline } from "./story";
import type { Ranking, RankingCardData } from "./types";

/** Format previews before crossing the server/client boundary. */
export function toRankingCard(ranking: Ranking): RankingCardData {
  const { id, title, icon, category, year, editionYear, scope, entityType } = ranking;
  return {
    id, title, icon, category, year, editionYear, scope, entityType,
    entryCount: ranking.items.length,
    ...(rankingHeadline(ranking) !== ranking.title ? { headline: rankingHeadline(ranking) } : {}),
    ...(posterUrl(ranking) ? { poster: posterUrl(ranking, undefined, true) } : {}),
    top: ranked(ranking).slice(0, 3).map(({ name, rank, flag, logo, value }) => ({
      name, rank, flag, logo, formatted: formatValue(ranking, value),
    })),
  };
}
