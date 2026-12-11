import "server-only";
import { countryInfo, getRanking } from "./data";
import { crossInsights, measureLabel, type CrossInsight } from "./cross-insights";
import { classifySemantics, LOW_CONFIDENCE } from "./semantics";
import { flagEmoji, formatValue, ranked } from "./format";
import { rankingHeadline, rankingInsightList } from "./story";
import { THEMES, type Theme } from "./themes";
import { themeLeaderFlip } from "./theme-story";
import type { Ranking } from "./types";
import { isCountryList } from "./entity";

export type ThemeRanking = { ranking: Ranking; headline: string; leaders: { name: string; flag: string; formatted: string }[] };
export type Recurring = { code: string; name: string; flag: string; lists: { id: string; title: string; rank: number }[] };

/** One column of the rank matrix: a country table of the theme. */
export type MatrixColumn = { ranking: Ranking; label: string; worse: boolean; n: number };
/** One row: a country and its position in each column (undefined when the table does not list it). */
export type MatrixRow = { code: string; name: string; flag: string; ranks: (number | undefined)[]; top10: number };
export type RankMatrix = { columns: MatrixColumn[]; rows: MatrixRow[] };

const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Countries × the theme's country tables: where each recurring country sits in every chapter at once. Rows are the countries
 * in the first ten of at least two tables (most appearances first, at most 12); with fewer than three such countries there is
 * no pattern to read and no matrix.
 */
function rankMatrix(rankings: Ranking[]): RankMatrix | undefined {
  const tables = rankings.filter((r) => isCountryList(r) && r.items.every((i) => i.country));
  if (tables.length < 3) return undefined;
  const columns: MatrixColumn[] = tables.map((r) => {
    const s = classifySemantics(r);
    return { ranking: r, label: capFirst(measureLabel(r)), worse: s.confidence >= LOW_CONFIDENCE && s.direction === "higher-is-worse", n: r.items.length };
  });
  const pos = tables.map((r) => new Map(ranked(r).map((e) => [e.country!, e.rank])));
  const names = new Map<string, string>();
  for (const r of tables) for (const i of r.items) if (!names.has(i.country!)) names.set(i.country!, countryInfo(i.country!)?.name ?? i.name);
  const rows: MatrixRow[] = [...names].map(([code, name]) => {
    const ranks = pos.map((m) => m.get(code));
    return { code, name, flag: flagEmoji(code), ranks, top10: ranks.filter((k) => k !== undefined && k <= 10).length };
  }).filter((row) => row.top10 >= 2)
    .sort((a, b) => b.top10 - a.top10 || a.ranks.reduce<number>((t, k) => t + (k ?? 999), 0) - b.ranks.reduce<number>((t, k) => t + (k ?? 999), 0) || a.name.localeCompare(b.name))
    .slice(0, 12);
  return rows.length >= 3 ? { columns, rows } : undefined;
}

/** Both tables strictly positive, so every shared country can be drawn on the scatter's (possibly logarithmic) axes. */
const plottable = (r: Ranking) => r.items.every((i) => i.value > 0);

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
  const cross = crossInsights(rankings, (c) => countryInfo(c)?.name, 0.5);
  for (const x of cross) {
    const key = [x.a.id, x.b.id].sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key); relations.push(x);
    if (relations.length === 3) break;
  }
  const sources = [...new Map(rankings.map((r) => [r.source.name, r.source.url])).entries()].map(([name, url]) => ({ name, url }));
  // One story only the chapters together can tell: two rivals who swap first place (src/lib/theme-story.ts).
  const flip = themeLeaderFlip(rankings);
  const matrix = rankMatrix(rankings);
  // Read together as charts: the strongest association, and a pattern breaker on a different pair, each drawn as a scatter.
  // The pair's pattern breaker, when there is one, is the highlighted dot.
  // A second scatter must not reuse either table of the first: two charts on the same axis read as one.
  const picked: CrossInsight[] = [];
  for (const x of relations.filter((y) => plottable(y.a) && plottable(y.b))) {
    if (picked.length < 2 && !picked.some((p) => [p.a.id, p.b.id].some((id) => id === x.a.id || id === x.b.id))) picked.push(x);
  }
  const scatters = picked.map((x) => {
    const breaker = cross.find((y) => y.kind === "pattern-breaker" && y.a.id === x.a.id && y.b.id === x.b.id);
    return { relation: x, breaker };
  });
  return { items, recurring, periods, findings, relations, sources, flip, matrix, scatters };
}

export const publishedThemes = () => THEMES.filter((theme) => themeRankings(theme).length >= 3);
