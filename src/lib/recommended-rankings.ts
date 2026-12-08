import type { Ranking } from "./types";
import { isPopularRanking } from "./home-rankings.ts";
import { classifySemantics, LOW_CONFIDENCE, SEMANTIC_LABEL, type SemanticType, type Semantics } from "./semantics.ts";

// "You may also like" as a small dataset graph: every candidate is connected to the page by a named relation (same subject,
// total ↔ per person, price ↔ income, market ↔ economy, layer of the same industry, shared entities, compatible period), and
// the strongest relation's reason is shown on the card. Same category alone is not a reason. Conceptual relations only:
// statistical ones (rank correlation) live in the page's "Same countries in other rankings" section with their own checks.

const STOP = new Set(["countries", "country", "total", "population", "world", "current", "constant", "value", "share", "largest", "highest", "lowest", "most", "best", "with", "from", "rate", "rates", "fastest", "growing", "people", "person", "annual", "ranking", "rankings", "index", "indicator", "total", "average", "real", "nominal", "economies", "capita", "prices", "price"]);
const terms = (r: Ranking) => new Set(`${r.title} ${r.short ?? ""}`.toLowerCase().replace(/at basic prices|constant prices|current us\$|\(.*?\)/g, " ").match(/[a-z]{4,}/g)?.filter((t) => !STOP.has(t)) ?? []);

/** Stable per-page rotation so neighbouring pages recommend different popular rankings. */
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type Relation = { ranking: Ranking; relation: string; reason: string; score: number };

const LAYER: Partial<Record<SemanticType, string>> = {
  "investment-flow": "the money going in", capacity: "the capacity built", count: "how many exist", consumption: "what it consumes",
  production: "what it produces", performance: "how well it performs",
};
const GATED: SemanticType[] = ["local-currency-amount", "projection", "binary-indicator", "unclassified"];
const isPrice = (s: Semantics, r: Ranking) => s.type === "product-price" || /\bprice level|consumer price|cost of living/i.test(r.title);
const isEarnings = (s: Semantics) => s.type === "income" || (s.type === "economic-output" && s.perCapita);

/**
 * Conceptual relations between two datasets, strongest first. Each returns the relation name (a Knowledge Graph edge label)
 * and a one-line reason for the reader. Pure: unit-tested by scripts/insights-check.mts.
 */
export function relationBetween(r: Ranking, o: Ranking): Omit<Relation, "ranking"> | undefined {
  const a = classifySemantics(r), b = classifySemantics(o);
  if (GATED.includes(b.type) || b.confidence < LOW_CONFIDENCE) return undefined;
  const shared = [...terms(r)].filter((t) => terms(o).has(t));
  const sameTopic = shared.length > 0;
  const sameCategory = r.category === o.category;
  // Total ↔ per person of the same subject: the two views every economic or count measure has.
  if (sameTopic && a.perCapita !== b.perCapita && (a.type === b.type || [a.type, b.type].every((t) => ["economic-output", "income", "consumption", "production", "money-flow"].includes(t))))
    return { relation: "per_person_view_of", reason: b.perCapita ? "The same measure per person, which removes country size" : "The total behind this per-person figure", score: 9 };
  // Prices read against what people earn, and against how fast prices change.
  if (isPrice(a, r) && isEarnings(b) && !/ratio|deflator|level|growth/i.test(o.title)) return { relation: "contextualizes", reason: b.type === "income" ? "What people earn — the context for what things cost" : "Economic output per person — the context for what things cost", score: 8 };
  if (isPrice(a, r) && (b.type === "rate-of-change" && /inflation|price/i.test(o.title))) return { relation: "contrasts_with", reason: "How fast prices are rising, not how high they are", score: 8 };
  if (isEarnings(a) && isPrice(b, o)) return { relation: "contextualizes", reason: a.type === "income" ? "What things cost — the other side of income" : "What things cost, next to output per person", score: 7 };
  if (isPrice(a, r) && isPrice(b, o)) return { relation: "comparable_with", reason: "Another price compared across countries", score: 7 };
  // People against the land and the pace of change.
  if (a.type === "population" && !a.ratio && /^(?:population|most populous)/i.test(r.title)) {
    if (b.type === "density") return { relation: "contextualizes", reason: "How crowded: people per square kilometre", score: 8 };
    if (b.type === "growth-rate" && /population/i.test(o.title)) return { relation: "contextualizes", reason: "How fast each population is changing", score: 8 };
    if (b.type === "geographic-area" && /land area|surface area|largest countries/i.test(o.title)) return { relation: "contextualizes", reason: "The land these people live on", score: 7 };
  }
  // A market valuation against the economy it sits in.
  if (a.type === "market-valuation" && b.type === "economic-output" && !b.perCapita && !b.ratio && b.currencyBasis.startsWith("usd")) return { relation: "contextualizes", reason: "The size of the economy behind the market", score: 8 };
  if (a.type === "market-valuation" && (/listed compan|market capitali[sz]ation to gdp|relative to gdp/i.test(o.title))) return { relation: "part_of", reason: "The same market from another angle", score: 8 };
  if (a.type === "economic-output" && !a.perCapita && b.type === "market-valuation") return { relation: "contextualizes", reason: "How much of this output is valued on stock markets", score: 7 };
  // Layers of one industry (AI: money, chips, power, data centres): same category, different kind of number.
  if (sameCategory && a.type !== b.type && ["investment-flow", "capacity", "count", "consumption", "production", "performance"].includes(a.type) && ["investment-flow", "capacity", "count", "consumption", "production", "performance"].includes(b.type))
    return { relation: "complements", reason: `Same industry, another layer: ${LAYER[b.type] ?? SEMANTIC_LABEL[b.type].toLowerCase()}`, score: 6 + (sameTopic ? 1 : 0) };
  // Same subject, same kind of number (e.g. two governance scores, two energy shares).
  if (sameTopic && a.type === b.type) return { relation: "comparable_with", reason: `Also about ${shared[0]}, measured the same way`, score: 4 + shared.length };
  if (sameTopic && sameCategory) return { relation: "related_to", reason: `Also about ${shared[0]}, from a different angle`, score: 3 + shared.length };
  return undefined;
}

/**
 * "You may also like" picks for the bottom of a ranking page: the strongest semantic relations first (each with its reason),
 * then popular rankings from other categories for discovery. `exclude` holds ids already linked on the page.
 */
export function recommendedRankings(r: Ranking, rankings: Ranking[], exclude: Iterable<string> = [], limit = 6): Relation[] {
  const skip = new Set([r.id, ...exclude]);
  const seed = hash(r.id);
  const own = new Set(r.items.flatMap((i) => (i.country ? [i.country] : [])));
  const related = rankings.filter((o) => !skip.has(o.id) && (o.scope ?? "") === (r.scope ?? ""))
    .flatMap((o) => {
      const rel = relationBetween(r, o);
      if (!rel) return [];
      // Shared entities and a compatible period make a comparison easier to read side by side.
      const overlap = own.size ? o.items.filter((i) => i.country && own.has(i.country)).length / own.size : 0;
      const bonus = (overlap >= 0.5 ? 1 : 0) + (Math.abs(o.year - r.year) <= 1 ? 1 : 0) + (isPopularRanking(o.id) ? 2 : 0) + (hash(o.id + seed) % 100) / 1000;
      return [{ ranking: o, ...rel, score: rel.score + bonus }];
    })
    .sort((x, y) => y.score - x.score);
  // One card per relation kind and reason, so six cards are not six near-identical World Bank series.
  const picks: Relation[] = [];
  const reasons = new Set<string>();
  for (const x of related) {
    if (picks.length >= Math.ceil(limit / 2) + 1) break;
    if (reasons.has(x.reason)) continue;
    picks.push(x);
    reasons.add(x.reason);
  }
  const taken = new Set(picks.map((x) => x.ranking.id));
  const pool = rankings.filter((o) => !skip.has(o.id) && !taken.has(o.id) && !o.scope && o.category !== r.category && isPopularRanking(o.id))
    .sort((a, b) => hash(a.id + seed) - hash(b.id + seed));
  const usedCategories = new Set<string>();
  for (const o of pool) {
    if (picks.length >= limit) break;
    if (usedCategories.has(o.category)) continue;
    picks.push({ ranking: o, relation: "popular", reason: "Popular in another category", score: 0 });
    usedCategories.add(o.category);
  }
  return picks;
}
