import "server-only";
import { countryInfo, getRanking } from "./data";
import { crossInsights, type CrossInsight } from "./cross-insights";
import { flagEmoji, formatValue, ranked } from "./format";
import { rankingHeadline, rankingInsightList } from "./story";
import { THEMES, type Theme } from "./themes";
import type { Ranking } from "./types";
import { isCountryList } from "./entity";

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
    if (!isCountryList(r)) continue;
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
  // Key findings: the strongest finding of each chapter, the three best across the theme (one per ranking).
  // Different kinds of finding first (three "X accounts for 70%" lines read as one finding); a chapter's next-best finding
  // stands in when its best repeats a kind already chosen.
  const candidates = rankings.flatMap((r) => rankingInsightList(r).slice(0, 3).filter((i) => i.text !== r.title).map((insight) => ({ ranking: r, insight })))
    .sort((a, b) => b.insight.score - a.insight.score);
  const findings: typeof candidates = [];
  for (const c of candidates) {
    if (findings.length === 3) break;
    if (findings.some((f) => f.ranking === c.ranking || f.insight.kind === c.insight.kind)) continue;
    findings.push(c);
  }
  for (const c of candidates) if (findings.length < 3 && !findings.some((f) => f.ranking === c.ranking)) findings.push(c);
  // How the chapters relate: gated, stable associations between this theme's own country tables (src/lib/cross-insights.ts).
  const relations: CrossInsight[] = [];
  const seen = new Set<string>();
  for (const x of crossInsights(rankings, (c) => countryInfo(c)?.name, 0.5)) {
    const key = [x.a.id, x.b.id].sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key); relations.push(x);
    if (relations.length === 3) break;
  }
  const sources = [...new Map(rankings.map((r) => [r.source.name, r.source.url])).entries()].map(([name, url]) => ({ name, url }));
  return { items, recurring, periods, findings, relations, sources };
}

export const publishedThemes = () => THEMES.filter((theme) => themeRankings(theme).length >= 3);
