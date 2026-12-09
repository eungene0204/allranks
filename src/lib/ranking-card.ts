import "server-only";
import { formatValue, parseFormatted, ranked } from "./format";
import { gridPosterUrls, posterUrl } from "./poster-spec";
import { isOrdinal, rankingHeadline, storyBars } from "./story";
import type { Ranking, RankingCardData } from "./types";

/** Format previews before crossing the server/client boundary. `poster` defaults to the ranking's own design;
 *  toRankingCards gives every card a poster chosen for the whole list so neighbouring cards differ. */
export function toRankingCard(ranking: Ranking, poster = posterUrl(ranking, undefined, true)): RankingCardData {
  const { id, title, icon, category, year, editionYear, scope, entityType, updatedAt } = ranking;
  const bars = storyBars(ranking, 3);
  const rows = ranked(ranking).slice(0, 3);
  // Bars start at zero, so when the top three sit within 10% of #1 they all draw the same length and say nothing.
  // Then the card drops them and prints each row's distance from #1 instead (value minus #1, in the ranking's unit).
  const close = bars.length >= 2 && bars.every((b) => b.pct !== null && b.pct >= 90);
  return {
    id, title, icon, category, year, editionYear, scope, entityType, updatedAt,
    entryCount: ranking.items.length,
    ...(rankingHeadline(ranking) !== ranking.title ? { headline: rankingHeadline(ranking) } : {}),
    ...(poster ? { poster } : {}),
    // Same bars and highlight as the page chart (storyBars): the headline's entry in the accent, the rest grey.
    top: rows.map(({ name, rank, flag, logo, value }, i) => ({
      name, rank, flag, logo, formatted: isOrdinal(ranking) ? "" : formatValue(ranking, value), pct: close ? null : bars[i]?.pct ?? null, hl: bars[i]?.hl ?? false,
      ...(close && i > 0 ? { gap: gapToLeader(ranking, value, rows[0].value) } : {}),
    })),
  };
}

/** Cards for a list shown together: every card gets a chart poster whose design and chart are chosen for the list. */
export function toRankingCards(rankings: Ranking[]): RankingCardData[] {
  const posters = gridPosterUrls(rankings);
  return rankings.map((r) => toRankingCard(r, posters.get(r.id)));
}

/** "−0.6", "+1.2 pts" or "tied": a row's distance from #1 as printed on cards. Plain figures ("85.6", "72.0%") are
 *  subtracted as printed, so the reader's own subtraction gives the same gap; percent units differ in points. */
function gapToLeader(ranking: Ranking, value: number, leader: number): string {
  const [a, b] = [formatValue(ranking, value), formatValue(ranking, leader)];
  const plain = /^-?[\d,]+(\.\d+)?%?$/;
  let size: string;
  let diff = value - leader;
  if (plain.test(a) && plain.test(b)) {
    const decimals = Math.max(...[a, b].map((x) => x.replace(/%$/, "").split(".")[1]?.length ?? 0));
    const num = (x: string) => Number(x.replace(/[,%]/g, ""));
    diff = num(a) - num(b);
    size = Math.abs(diff).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + (a.endsWith("%") ? " pts" : "");
  } else size = formatValue(ranking, Math.abs(diff));
  if (parseFormatted(size) === 0) return "tied";
  return `${diff < 0 ? "−" : "+"}${size}`;
}
