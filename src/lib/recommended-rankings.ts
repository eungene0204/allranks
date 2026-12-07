import type { Ranking } from "./types";
import { isPopularRanking } from "./home-rankings.ts";

const STOP = new Set(["countries", "country", "total", "population", "world", "current", "constant", "value", "share", "largest", "highest", "lowest", "most", "best", "with", "from", "rate", "rates"]);
const terms = (r: Ranking) => new Set(`${r.title} ${r.short ?? ""}`.toLowerCase().match(/[a-z]{4,}/g)?.filter((t) => !STOP.has(t)) ?? []);

/** Stable per-page rotation so neighbouring pages recommend different popular rankings. */
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * "You may also like" picks for the bottom of a ranking page: closest topics in the same
 * category and scope first, then popular rankings from other categories for discovery.
 * `exclude` holds ids already linked on the page (e.g. related readings).
 */
export function recommendedRankings(r: Ranking, rankings: Ranking[], exclude: Iterable<string> = [], limit = 6): Ranking[] {
  const skip = new Set([r.id, ...exclude]);
  const own = terms(r);
  const seed = hash(r.id);
  const sameScope = rankings.filter((o) => !skip.has(o.id) && (o.scope ?? "") === (r.scope ?? ""));
  const similar = sameScope.filter((o) => o.category === r.category)
    .map((o) => ({ o, score: [...terms(o)].filter((t) => own.has(t)).length * 4 + (o.year === r.year ? 1 : 0) + (isPopularRanking(o.id) ? 2 : 0) + (hash(o.id + seed) % 100) / 1000 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.ceil(limit / 2)).map(({ o }) => o);
  const taken = new Set(similar.map((o) => o.id));
  const pool = rankings.filter((o) => !skip.has(o.id) && !taken.has(o.id) && !o.scope && o.category !== r.category && isPopularRanking(o.id))
    .sort((a, b) => hash(a.id + seed) - hash(b.id + seed));
  const discovery: Ranking[] = [];
  const usedCategories = new Set<string>();
  for (const o of pool) if (discovery.length < limit - similar.length && !usedCategories.has(o.category)) { discovery.push(o); usedCategories.add(o.category); }
  return [...similar, ...discovery];
}
