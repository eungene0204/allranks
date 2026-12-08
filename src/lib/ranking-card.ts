import "server-only";
import { formatValue, ranked } from "./format";
import { groupLooks, lookPosterUrl, posterSpec, posterUrl, type Look, type Spec } from "./poster-spec";
import { rankingHeadline } from "./story";
import type { Ranking, RankingCardData } from "./types";

/** Format previews before crossing the server/client boundary. `look` gives a ranking without its own poster design a
 *  chart poster; toRankingCards chooses looks for a whole list so neighbouring cards differ. */
export function toRankingCard(ranking: Ranking, look?: Look): RankingCardData {
  const { id, title, icon, category, year, editionYear, scope, entityType } = ranking;
  const poster = posterUrl(ranking, undefined, true) ?? (look && ranking.items.length ? lookPosterUrl(ranking, look, true) : undefined);
  return {
    id, title, icon, category, year, editionYear, scope, entityType,
    entryCount: ranking.items.length,
    ...(rankingHeadline(ranking) !== ranking.title ? { headline: rankingHeadline(ranking) } : {}),
    ...(poster ? { poster } : {}),
    top: ranked(ranking).slice(0, 3).map(({ name, rank, flag, logo, value }) => ({
      name, rank, flag, logo, formatted: formatValue(ranking, value),
    })),
  };
}

/** Cards for a list shown together: every card gets a chart poster, its own design or a look chosen for the list. */
export function toRankingCards(rankings: Ranking[]): RankingCardData[] {
  const own = rankings.flatMap((r) => { const s = posterUrl(r) ? posterSpec(r) : undefined; return s ? [s] : [] as Spec[]; });
  const looks = groupLooks(rankings.filter((r) => !posterUrl(r)), own);
  return rankings.map((r) => toRankingCard(r, looks.get(r.id)));
}
