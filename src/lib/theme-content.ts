import "server-only";
import { getRanking } from "./data";
import { flagEmoji, formatValue, ranked } from "./format";
import { rankingHeadline } from "./story";
import { THEMES, type Theme } from "./themes";
import type { Ranking } from "./types";

export type ThemeRanking = { ranking: Ranking; headline: string; leaders: { name: string; flag: string; formatted: string }[] };
export type Recurring = { code: string; name: string; flag: string; lists: { id: string; title: string; rank: number }[] };

export const themeRankings = (theme: Theme): Ranking[] => theme.rankingIds.map(getRanking).filter((r) => r !== undefined);

export function themeContent(theme: Theme) {
  const rankings = themeRankings(theme);
  const items: ThemeRanking[] = rankings.map((ranking) => ({
    ranking,
    headline: rankingHeadline(ranking),
    leaders: ranked(ranking).slice(0, 3).map((e) => ({ name: e.name, flag: e.flag, formatted: formatValue(ranking, e.value) })),
  }));
  // Countries that appear in the first ten of several country tables in the bundle (entities and city lists excluded).
  const hits = new Map<string, Recurring>();
  for (const r of rankings) {
    if (r.scope || r.multi || r.entityType) continue;
    for (const e of ranked(r).slice(0, 10)) {
      if (!e.country) continue;
      const row = hits.get(e.country) ?? { code: e.country, name: e.name, flag: flagEmoji(e.country), lists: [] };
      row.lists.push({ id: r.id, title: r.short ?? r.title, rank: e.rank });
      hits.set(e.country, row);
    }
  }
  const recurring = [...hits.values()].filter((x) => x.lists.length >= 2)
    .sort((a, b) => b.lists.length - a.lists.length || a.name.localeCompare(b.name)).slice(0, 8);
  const periods = [...new Set(rankings.map((r) => String(r.asOf ?? r.year)))].sort();
  return { items, recurring, periods };
}

export const publishedThemes = () => THEMES.filter((theme) => themeRankings(theme).length >= 3);
