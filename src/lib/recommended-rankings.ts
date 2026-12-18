import type { Ranking } from "./types";
import { THEMES } from "./themes.ts";
import countries from "../../data/countries.json" with { type: "json" };
import { isPopularRanking } from "./home-rankings.ts";
import { classifySemantics, LOW_CONFIDENCE, SEMANTIC_LABEL, type SemanticType, type Semantics } from "./semantics.ts";

// "You may also like" as a small dataset graph: every candidate is connected to the page by a named relation (same subject,
// total ↔ per person, price ↔ income, market ↔ economy, layer of the same industry, shared entities, compatible period), and
// the strongest relation's reason is shown on the card. Same category alone is not a reason. Conceptual relations only:
// statistical ones (rank correlation) live in the page's "Same countries in other rankings" section with their own checks.

const STOP = new Set(["countries", "country", "total", "population", "world", "current", "constant", "value", "share", "largest", "highest", "lowest", "most", "best", "with", "from", "rate", "rates", "fastest", "growing", "people", "person", "annual", "ranking", "rankings", "index", "indicator", "total", "average", "real", "nominal", "economies", "capita", "prices", "price"]);
const terms = (r: Ranking) => new Set(`${r.title} ${r.short ?? ""}`.toLowerCase().replace(/at basic prices|constant prices|current us\$|\(.*?\)/g, " ").match(/[a-z]{4,}/g)?.filter((t) => !STOP.has(t)) ?? []);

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
  if (isPrice(a, r) && isPrice(b, o)) return { relation: "comparable_with", reason: "Another published price measure", score: 7 };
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
  if (sameTopic && a.type === b.type) return { relation: "comparable_with", reason: r.unit === o.unit ? `Also about ${shared[0]}, measured in the same unit` : `Related measure of ${shared[0]}, with its own unit`, score: 4 + shared.length };
  if (sameTopic && sameCategory) return { relation: "related_to", reason: `Also about ${shared[0]}, from a different angle`, score: 3 + shared.length };
  return undefined;
}

/** Compact, deterministic catalog index. Named relationships retain their explanatory wording.
 * Topic-only links make no claim that the numerical units or measurements are comparable. */
export type Recommendation = Omit<Relation, "ranking"> & { id: string };
export type RecommendationIndex = Record<string, Recommendation[]>;

const common = new Set([...STOP, "the", "and", "for", "this", "that", "were", "based", "data", "number", "using", "source", "percent", "percentage", "year", "years", "million", "billion", "dollar", "dollars", "united", "states", "ranking", "rankings", "ranked", "according", "provided", "published", "country", "countries", "source", "listed", "reference", "estimates", "estimate", "based", "indicator", "indicators", "international", "national"]);
const countryNames = new Map(countries.map(c=>[c.code,c.name]));
function words(text: string) {
  return (text.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(w => !common.has(w));
}
function document(r: Ranking) {
  const vector = new Map<string, number>();
  const geographic = new Set(words(countryNames.get(r.scope ?? "") ?? ""));
  for (const [text, weight] of [[r.title, 3], [r.short ?? "", 2], [r.desc, 1]] as const) {
    for (const word of new Set(words(text).filter(w=>!geographic.has(w)))) vector.set(word, (vector.get(word) ?? 0) + weight);
  }
  return vector;
}
export function buildRecommendationIndex(rankings: Ranking[]): RecommendationIndex {
  const count = rankings.length;
  const vectors = rankings.map(document);
  const postings = new Map<string, number[]>();
  vectors.forEach((vector, i) => {
    for (const word of vector.keys()) {
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word)!.push(i);
    }
  });
  const norms = vectors.map(vector => {
    let norm = 0;
    for (const [word, weight] of vector) {
      const tfidf = weight * (1 + Math.log((count + 1) / (postings.get(word)!.length + 1)));
      vector.set(word, tfidf);
      norm += tfidf * tfidf;
    }
    return Math.sqrt(norm) || 1;
  });
  const coverage = rankings.map(r => new Set(r.items.flatMap(i => i.country ? [i.country] : [])));
  const byId = new Map(rankings.map((r,i)=>[r.id,i]));
  const titleTerms = rankings.map(r => { const geography = new Set(words(countryNames.get(r.scope ?? "") ?? "")); return new Set(words(r.title).filter(w=>!geography.has(w))); });
  const semantics = rankings.map(classifySemantics);
  const popular = rankings.flatMap((r,i) => isPopularRanking(r.id) ? [i] : []);
  const incoming = new Map<string, number>();
  const result: RecommendationIndex = {};
  for (const [i,r] of rankings.entries()) {
    const similarities = new Map<number, number>();
    for (const [word, weight] of vectors[i]) {
      const matches = postings.get(word)!;
      // Extremely common words have little discriminating power.
      if (matches.length > count * .25) continue;
      for (const j of matches) {
        if (i === j) continue;
        similarities.set(j, (similarities.get(j) ?? 0) + weight * vectors[j].get(word)! / (norms[i] * norms[j]));
      }
    }
    const shortlist = [...similarities].filter(([,score]) => score >= .075)
      .sort((a,b) => b[1]-a[1] || rankings[a[0]].id.localeCompare(rankings[b[0]].id)).slice(0, 80).map(([j])=>j);
    const candidates: Recommendation[] = [];
    const themes = THEMES.filter(t=>t.rankingIds.includes(r.id));
    const thematic = themes.flatMap(t=>t.rankingIds.flatMap(id=>byId.has(id)?[byId.get(id)!]:[]));
    const a = semantics[i];
    const contextual = !r.scope && (isPrice(a,r) || isEarnings(a) || a.type==="market-valuation")
      ? rankings.flatMap((o,j) => !o.scope && (isPrice(semantics[j],o) || isEarnings(semantics[j]) || (semantics[j].type==="rate-of-change" && /inflation|price/i.test(o.title)) || semantics[j].type==="market-valuation") ? [j] : [])
      : [];
    for (const j of new Set([...shortlist, ...popular, ...contextual, ...thematic])) {
      const o = rankings[j];
      if (i===j) continue;
      const lexical = similarities.get(j) ?? 0;
      const sameScope = (r.scope ?? "") === (o.scope ?? "");
      const relation = sameScope && (!r.scope || [...titleTerms[i]].some(t=>titleTerms[j].has(t))) ? relationBetween(r,o) : undefined;
      // Explicit cross-topic relationships are useful; a weak shared word by itself is insufficient.
      const theme = themes.find(t=>t.rankingIds.includes(o.id));
      const sharedTitle = [...titleTerms[i]].some(term => titleTerms[j].has(term));
      if (!theme && (!relation || relation.score < 7) && (!sharedTitle || lexical < (r.category === o.category ? .12 : .35))) continue;
      if (!theme && r.category !== o.category && (!relation || relation.score < 7)) continue;
      if (!sameScope && lexical < .28) continue;
      const overlap = coverage[i].size && coverage[j].size ? [...coverage[i]].filter(c=>coverage[j].has(c)).length / new Set([...coverage[i],...coverage[j]]).size : 0;
      const period = Math.max(0, 1-Math.abs(r.year-o.year)/5);
      const score = lexical * .5 + Number(r.category===o.category)*.15 + overlap*.1 + period*.05 + (relation ? Math.min(relation.score,10)/10*.2 : 0) + Number(Boolean(theme))*.15 + Number(isPopularRanking(o.id))*.025;
      const reason = relation?.reason ?? (theme ? `Part of the theme: ${theme.title}` : "Related subject, with its own measure and coverage");
      candidates.push({ id:o.id, relation:relation?.relation ?? "topic", reason, score });
    }
    candidates.sort((a,b) => b.score-a.score || a.id.localeCompare(b.id));
    // A small deterministic opportunity for underlinked candidates of near-equivalent relevance.
    const top = candidates.slice(0, 32);
    const selected: Recommendation[] = [];
    while (top.length && selected.length < 24) {
      const best = top[0].score;
      const near = top.filter(c => best-c.score <= .015);
      near.sort((a,b)=>(incoming.get(a.id)??0)-(incoming.get(b.id)??0) || b.score-a.score || a.id.localeCompare(b.id));
      const pick = near[0];
      selected.push(pick);
      top.splice(top.indexOf(pick),1);
      if (selected.length <= 8) incoming.set(pick.id,(incoming.get(pick.id)??0)+1);
    }
    result[r.id] = selected;
  }
  return result;
}

const indexes = new WeakMap<Ranking[], RecommendationIndex>();
export function recommendedRankings(r: Ranking, rankings: Ranking[], exclude: Iterable<string> = [], limit = 8): Relation[] {
  let index = indexes.get(rankings);
  if (!index) {
    index = buildRecommendationIndex(rankings);
    indexes.set(rankings,index);
  }
  return selectRecommendations(r, rankings, index, exclude, limit);
}
export function selectRecommendations(r: Ranking, rankings: Ranking[], index: RecommendationIndex, exclude: Iterable<string> = [], limit=8): Relation[] {
  const skip = new Set([r.id,...exclude]);
  const byId = new Map(rankings.map(o=>[o.id,o]));
  const pool = (index[r.id]??[]).filter(o=>!skip.has(o.id) && byId.has(o.id));
  const selected: Recommendation[] = [];
  const reasons = new Map<string, number>();
  for (const pick of pool) {
    if (selected.length >= limit) break;
    if ((reasons.get(pick.reason) ?? 0) >= 2) continue;
    selected.push(pick);
    reasons.set(pick.reason,(reasons.get(pick.reason)??0)+1);
  }
  for (const pick of pool) {
    if (selected.length >= limit) break;
    if (!selected.includes(pick)) selected.push(pick);
  }
  return selected.map(({id,...relation})=>({ranking:byId.get(id)!,...relation}));
}
