import type { Ranking } from "./types";

// Editorially selected high-interest, easy-to-compare topics; the site has no page-view analytics.
const POPULAR_RANKING_IDS = new Set([
  "big-mac",
  "billionaires",
  "corruption-perceptions",
  "gdp-growth",
  "gdp-nominal",
  "gdp-per-capita",
  "happiness",
  "inflation",
  "internet-speed-fixed",
  "internet-speed-mobile",
  "internet-users",
  "largest-cities",
  "largest-companies",
  "math-scores",
  "military-spending",
  "millionaires",
  "nobel-laureates",
  "oil-production",
  "population",
  "pet-cat-ownership",
  "pet-dog-ownership",
  "press-freedom-index",
  "qs-universities",
  "renewable-electricity",
  "stock-market-cap",
  "tallest-buildings",
  "top-websites",
  "unemployment",
  "gasoline",
]);

// Recently added editions may be useful on /latest even when their source data is historical.
const RECENTLY_ADDED_LATEST_IDS = new Set(["ivy-league-admission-rates-2022"]);

/** Hand-picked high-interest topics (also favoured by the daily chart picker). */
export const isPopularRanking = (id: string) => POPULAR_RANKING_IDS.has(id);

export function allLatestRankings(rankings: Ranking[], year = new Date().getFullYear()): Ranking[] {
  return rankings
    // A ranking for next year's edition can be published during the current year.
    .filter((ranking) => {
      const publicationYear = ranking.editionYear ?? ranking.year;
      return publicationYear === year || (ranking.editionYear === year + 1 && ranking.source.verified) || RECENTLY_ADDED_LATEST_IDS.has(ranking.id);
    })
    .sort((a, b) => Number(Boolean(b.editionYear)) - Number(Boolean(a.editionYear)) || (b.asOf ?? "").localeCompare(a.asOf ?? "") || b.updatedAt.localeCompare(a.updatedAt));
}

const HOME_LATEST_MAX = 9;
const HOME_LATEST_MIN = 6;
const sourceFamily = (r: Ranking) => {
  try { return new URL(r.source.url ?? "").hostname.replace(/^www\./, ""); } catch { return r.source.name; }
};

/**
 * The home page's "Latest rankings": only current editions (the publisher's edition or reference year is this year, or a verified
 * next-year edition — never historical data), newest on AllRanks first, at most one per source site so a batch of event rankings
 * from one publisher (World Athletics, TOP500) does not fill the row. Up to nine; early in a year, last year's editions top it up to six.
 */
export function latestHomeRankings(rankings: Ranking[], year = new Date().getFullYear()): Ranking[] {
  const current = (y: number) => allLatestRankings(rankings, y).filter((r) => !r.scope && !RECENTLY_ADDED_LATEST_IDS.has(r.id) && (r.editionYear ?? r.year) >= y);
  const pick = (pool: Ranking[], out: Ranking[], families: Set<string>, max: number) => {
    for (const r of [...pool].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      if (out.length >= max) break;
      if (out.some((o) => o.id === r.id) || families.has(sourceFamily(r))) continue;
      families.add(sourceFamily(r));
      out.push(r);
    }
    return out;
  };
  const families = new Set<string>();
  const out = pick(current(year), [], families, HOME_LATEST_MAX);
  return out.length >= HOME_LATEST_MIN ? out : pick(current(year - 1), out, families, HOME_LATEST_MIN);
}

export function popularHomeRankings(rankings: Ranking[], year = new Date().getFullYear()): Ranking[] {
  const latestIds = new Set(latestHomeRankings(rankings, year).map((ranking) => ranking.id));
  return rankings.filter((ranking) => POPULAR_RANKING_IDS.has(ranking.id) && !latestIds.has(ranking.id));
}
