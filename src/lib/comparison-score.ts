import type { Ranking } from "./types";
import { compareRankings, countryValues, midranks, spearman } from "./ranking-correlations.ts";
import { relationBetween } from "./recommended-rankings.ts";
import { classifySemantics, LOW_CONFIDENCE } from "./semantics.ts";

// Which comparisons to recommend in "Same countries in other rankings". A high |ρ| is not by itself a story: AI investment
// and service exports line up mostly because both grow with the size of the economy. Each eligible comparison is scored on
// five criteria (each 0–1) and ordered by the weighted sum. Pure: re-derived by scripts/insights-check.mts.

/** Initial weights (sum 1). Tune them from reader behaviour (clicks on comparison cards) once that data exists. */
export const COMPARISON_WEIGHTS = { semantic: 0.3, novelty: 0.25, statistical: 0.2, comparability: 0.15, visual: 0.1 } as const;
export type ComparisonCriteria = Record<keyof typeof COMPARISON_WEIGHTS, number>;

/** Common factors behind most country associations: size of the economy, number of people, average income. */
export const CONFOUNDERS = [
  { id: "gdp-nominal", label: "economy size (GDP)" },
  { id: "population", label: "population size" },
  { id: "gdp-per-capita", label: "income level (GDP per person)" },
] as const;

export type Confounder = { id: string; label: string; partial: number; n: number };

export type ScoredComparison = NonNullable<ReturnType<typeof compareRankings>> & {
  score: number;
  criteria: ComparisonCriteria;
  /** The conceptual relation between the two tables, when there is one (shown to the reader as the reason). */
  relation?: string;
  /** The common factor that accounts for the largest part of ρ, with the partial ρ left after controlling for it. */
  confounder?: Confounder;
};

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** Partial Spearman ρ of a and b controlling for c, on the countries all three list (ranks recomputed in that sample). */
export function partialRho(a: Ranking, b: Ranking, c: Ranking): { partial: number; n: number } | undefined {
  const va = countryValues(a), vb = countryValues(b), vc = countryValues(c);
  if (!va || !vb || !vc) return;
  const codes = [...va.keys()].filter((k) => vb.has(k) && vc.has(k)).sort();
  if (codes.length < 20) return;
  const ra = midranks(codes.map((k) => va.get(k)!), a.order), rb = midranks(codes.map((k) => vb.get(k)!), b.order), rc = midranks(codes.map((k) => vc.get(k)!), c.order);
  const ab = spearman(ra, rb), ac = spearman(ra, rc), bc = spearman(rb, rc);
  if (ab === undefined || ac === undefined || bc === undefined) return;
  const denominator = Math.sqrt((1 - ac ** 2) * (1 - bc ** 2));
  // One side is (almost) the common factor itself: nothing is left once it is held fixed.
  if (denominator < 1e-6) return { partial: 0, n: codes.length };
  return { partial: Math.max(-1, Math.min(1, (ab - ac * bc) / denominator)), n: codes.length };
}

/** ρ of a table with a common factor on their own shared sample (periods may differ), cached across pages. */
const factorCache = new WeakMap<Ranking, Map<string, number | null>>();
function factorRho(x: Ranking, c: Ranking): number | undefined {
  let row = factorCache.get(x);
  if (!row) factorCache.set(x, (row = new Map()));
  if (!row.has(c.id)) {
    const vx = countryValues(x), vc = countryValues(c);
    const codes = vx && vc ? [...vx.keys()].filter((k) => vc.has(k)) : [];
    row.set(c.id, codes.length < 20 ? null : spearman(midranks(codes.map((k) => vx!.get(k)!), x.order), midranks(codes.map((k) => vc!.get(k)!), c.order)) ?? null);
  }
  return row.get(c.id) ?? undefined;
}

/**
 * The common factor that explains most of the association; undefined when none applies or none explains anything.
 * Candidates are screened with pairwise ρ (cheap, cached); the chosen factor's partial ρ is then recomputed exactly on the
 * countries all three tables list, and that exact value is what the page prints.
 */
export function strongestConfounder(a: Ranking, b: Ranking, lookup: (id: string) => Ranking | undefined, rho: number): Confounder | undefined {
  let pick: { c: Ranking; label: string; approx: number } | undefined;
  for (const { id, label } of CONFOUNDERS) {
    const c = lookup(id);
    if (!c || c.id === a.id || c.id === b.id || (c.scope ?? "") !== (a.scope ?? "")) continue;
    const ac = factorRho(a, c), bc = factorRho(b, c);
    if (ac === undefined || bc === undefined) continue;
    const approx = Math.sign(rho) * (rho - ac * bc) / Math.sqrt(Math.max(1e-12, (1 - ac ** 2) * (1 - bc ** 2)));
    if (!pick || approx < pick.approx) pick = { c, label, approx };
  }
  if (!pick) return;
  const exact = partialRho(a, b, pick.c);
  return exact && Math.sign(rho) * exact.partial < Math.abs(rho) ? { id: pick.c.id, label: pick.label, ...exact } : undefined;
}

/** Share of the association left once the strongest common factor is held fixed (1 = nothing explained). */
export const retainedShare = (rho: number, confounder?: Confounder) =>
  Math.abs(rho) < 0.1 ? 0 : confounder ? clamp((Math.sign(rho) * confounder.partial) / Math.abs(rho)) : 1;

const UNCOMPARABLE = new Set(["local-currency-amount", "projection", "binary-indicator", "unclassified"]);

/** Score one eligible comparison of `r` with another table on the five criteria. */
export function scoreComparison(r: Ranking, c: NonNullable<ReturnType<typeof compareRankings>>, lookup: (id: string) => Ranking | undefined): ScoredComparison {
  return scoreRelatedComparison(r, c, lookup, relationBetween(r, c.ranking));
}

function semanticScore(r: Ranking, o: Ranking, rel: ReturnType<typeof relationBetween>) {
  return rel ? clamp(rel.score / 9) : r.category === o.category ? 0.3 : 0.1;
}

function scoreRelatedComparison(r: Ranking, c: NonNullable<ReturnType<typeof compareRankings>>, lookup: (id: string) => Ranking | undefined, rel: ReturnType<typeof relationBetween>): ScoredComparison {
  const o = c.ranking;
  const a = classifySemantics(r), b = classifySemantics(o);
  const strength = Math.abs(c.rho);

  // 1. Subject and meaning: a named conceptual relation (scores 3–9 in relationBetween), else the same category.
  const semantic = semanticScore(r, o, rel);

  // 2. Room for a new finding: what is left after size/income is held fixed, minus pairs related by construction.
  // Below |ρ| 0.1 there is no association to explain away.
  const confounder = strength < 0.1 ? undefined : strongestConfounder(r, o, lookup, c.rho);
  // One side is itself a common factor (the GDP or population page).
  const isFactor = CONFOUNDERS.some(({ id }) => id === r.id || id === o.id);
  // A close match is that factor again, a near-zero ρ shows nothing: the middle (|ρ| ≈ 0.5) has most to tell.
  // Elsewhere: the share of ρ left after the factor is held fixed, scaled down for weak associations (|ρ| < 0.3).
  let novelty = isFactor ? 4 * strength * (1 - strength) : retainedShare(c.rho, confounder) * Math.min(1, strength / 0.3);
  if (rel && ["per_person_view_of", "part_of"].includes(rel.relation)) novelty *= 0.2; // one is computed from the other
  if (r.source.name === o.source.name && a.type === b.type) novelty *= 0.6; // sibling series of one database
  if (strength >= 0.95) novelty *= 0.2; // near-identical orders teach nothing new

  // 3. Statistical relevance: strength, discounted for small samples.
  const statistical = strength * Math.min(1, Math.sqrt(c.count / 80));

  // 4. Comparability: coverage of both tables, the same basis (both totals or both ratios), confident classification.
  const coverage = Math.min(c.count / c.leftTotal, c.count / c.rightTotal);
  const confident = a.confidence >= LOW_CONFIDENCE && b.confidence >= LOW_CONFIDENCE && !UNCOMPARABLE.has(a.type) && !UNCOMPARABLE.has(b.type);
  const comparability = 0.5 * coverage + 0.25 * (a.ratio === b.ratio ? 1 : 0) + 0.25 * (confident ? 1 : 0);

  // 5. Visual effect of the rank scatter: enough points to see a cloud, few ties, a visible but not trivial pattern.
  const nScore = c.count < 30 ? c.count / 30 : c.count > 150 ? Math.max(0.5, 150 / c.count) : 1;
  const distinct = (axis: "x" | "y") => new Set(c.points.map((p) => p[axis])).size / c.points.length;
  const visual = 0.4 * nScore + 0.4 * Math.min(distinct("x"), distinct("y")) + 0.2 * (strength >= 0.3 && strength < 0.95 ? 1 : 0.4);

  const criteria = { semantic, novelty, statistical, comparability, visual };
  const score = (Object.keys(COMPARISON_WEIGHTS) as (keyof ComparisonCriteria)[]).reduce((sum, k) => sum + COMPARISON_WEIGHTS[k] * criteria[k], 0);
  return { ...c, score, criteria, relation: rel?.reason, confounder };
}

/**
 * Every eligible comparison for `r` that is related in subject (MIN_SEMANTIC), scored and ordered by recommendation score (ties: |ρ|, then id). The first `lead`
 * (the cards with scatter plots) skip near-duplicates of each other: two copies of one series (|ρ| ≥ 0.95 between them)
 * would show the same plot twice, so the second moves down behind the next distinct pick.
 */
/** Below this semantic score (no named relation and a different category) a pair is not shown at all: a strong or weak ρ
 *  between unrelated subjects (millionaires and fish ownership) has no story to tell, however tidy the scatter. */
export const MIN_SEMANTIC = 0.3;

export function recommendedComparisons(r: Ranking, comparisons: NonNullable<ReturnType<typeof compareRankings>>[], lookup: (id: string) => Ranking | undefined, lead = 3): ScoredComparison[] {
  return orderComparisons(comparisons.map((c) => scoreComparison(r, c, lookup))
    .filter((c) => c.criteria.semantic >= MIN_SEMANTIC), lead);
}

/** Only calculate correlations and common factors for pairs the recommendation section can show. */
export function recommendedRankingComparisons(r: Ranking, rankings: Ranking[], lookup: (id: string) => Ranking | undefined, lead = 3): ScoredComparison[] {
  if (!countryValues(r)) return [];
  const scored: ScoredComparison[] = [];
  for (const other of rankings) {
    if (r.id === other.id || r.year !== other.year || r.asOf !== other.asOf || !countryValues(other)) continue;
    const rel = relationBetween(r, other);
    if (semanticScore(r, other, rel) < MIN_SEMANTIC) continue;
    const comparison = compareRankings(r, other);
    if (comparison) scored.push(scoreRelatedComparison(r, comparison, lookup, rel));
  }
  return orderComparisons(scored, lead);
}

function orderComparisons(scored: ScoredComparison[], lead: number): ScoredComparison[] {
  const sorted = scored.sort((x, y) => y.score - x.score || Math.abs(y.rho) - Math.abs(x.rho) || x.ranking.id.localeCompare(y.ranking.id));
  const picked: ScoredComparison[] = [];
  const rest: ScoredComparison[] = [];
  for (const c of sorted) {
    const duplicate = picked.length < lead && picked.some((p) => Math.abs(compareRankings(p.ranking, c.ranking)?.rho ?? 0) >= 0.95);
    (picked.length < lead && !duplicate ? picked : rest).push(c);
  }
  return [...picked, ...rest];
}

/** One sentence on the common factor, for the reader; undefined when it explains little. */
export function confounderNote(rho: number, confounder?: Confounder): string | undefined {
  if (!confounder || Math.abs(rho) < 0.1) return;
  const kept = retainedShare(rho, confounder);
  if (kept > 0.75) return;
  const p = confounder.partial.toFixed(2);
  return kept < 0.35
    ? `Largely shared ${confounder.label}: holding it fixed, ρ falls to ${p} (${confounder.n} countries).`
    : `Partly shared ${confounder.label}: holding it fixed, ρ falls to ${p} (${confounder.n} countries).`;
}
