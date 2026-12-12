import type { Column } from "./columns";
import { getRanking } from "./data";
import { anyPosterUrl } from "./poster-spec";
import { rankingHeadline } from "./story";
import type { Ranking } from "./types";

/** The infographic of the ranking a column analyses (its first one): the same image on the home card and in the column. */
export function columnPoster(column: Column): { ranking: Ranking; src: string; alt: string } | undefined {
  const ranking = getRanking(column.rankingIds[0] ?? "");
  const src = ranking && anyPosterUrl(ranking, undefined, true);
  return ranking && src ? { ranking, src, alt: `Infographic: ${ranking.title}. ${rankingHeadline(ranking)}` } : undefined;
}
