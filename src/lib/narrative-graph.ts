import type { Ranking } from "./types";
import { relationBetween } from "./recommended-rankings.ts";
import { compareRankings, countryValues, midranks, spearman } from "./ranking-correlations.ts";
import { RANK_PAIRS } from "./rank-pair-list.ts";
import { classifySemantics, LOW_CONFIDENCE, type Semantics } from "./semantics.ts";
import { isCountryList, rankingEntity } from "./entity.ts";
import { isPopularRanking } from "./home-rankings.ts";
import { ranked } from "./format.ts";
import { countryInText } from "./insight-engine.ts";
import { CONFOUNDERS, retainedShare, strongestConfounder } from "./comparison-score.ts";

// Narrative Graph: how one ranking leads to the next. Every edge has one of eight story relations and the evidence behind it
// (a semantic rule from relationBetween, a curated pair from rank-pair-list.ts, or a rank correlation with its sample size).
// "Next question" cards on ranking pages are built from these edges, so a recommendation always says why it is the next read.
// Pure (no server-only): checked by scripts/insights-check.mts.

export type NarrativeEdgeType =
  | "NORMALIZES"       // the same measure on another basis (total ↔ per person / share of GDP)
  | "COMPLEMENTS"      // another layer or angle on the same subject
  | "CONTRASTS"        // a measure that reads the subject the other way (level vs rate of change)
  | "CORRELATES"       // a strong rank association on shared countries (association, not cause)
  | "DECOMPOSES"       // the same whole seen from a part or ratio of it
  | "CONTEXTUALIZES"   // the yardstick a number should be read against (prices ↔ income, market ↔ economy)
  | "TEMPORAL_CHANGE"  // the same series for another period
  | "RANK_REVERSAL";   // a paired measure whose order differs markedly on the same countries

export type NarrativeEdge = {
  type: NarrativeEdgeType;
  to: Ranking;
  /** One line for the reader: why this is the next ranking to read. */
  reason: string;
  /** The question the next ranking answers, phrased as a question (never a claim about the answer). */
  question: string;
  score: number;
  /** Statistical edges: what the number was computed on. */
  basis?: { rho: number; n: number };
};

const CONCEPTUAL: Record<string, NarrativeEdgeType> = {
  per_person_view_of: "NORMALIZES", contextualizes: "CONTEXTUALIZES", contrasts_with: "CONTRASTS",
  complements: "COMPLEMENTS", comparable_with: "COMPLEMENTS", related_to: "COMPLEMENTS", part_of: "DECOMPOSES",
};
const period = (r: Ranking) => String(r.asOf ?? r.year);
/** The series a ranking belongs to, without its year: two periods of one series share it. */
const seriesKey = (r: Ranking) => r.source.url ? `${r.source.url}|${r.unit}|${r.title.replace(/\b(?:19|20)\d\d\b/g, "").trim()}` : undefined;

/** A curated pair is a change of basis when one side divides the other's quantity (per person, share of GDP or population),
 *  not when it sets a price against an income. */
const isRebasing = (question: string, a: Semantics, b: Semantics) => a.ratio !== b.ratio
  && ![a.type, b.type].includes("product-price") && (a.type === b.type || /\b(?:as a share|their share|per 100,000|per person)\b/i.test(question));
/** Targets whose order is not a measurement to compare (national currencies, projections, yes/no lists, unknown kinds). */
export const UNCOMPARABLE = new Set(["local-currency-amount", "projection", "binary-indicator", "unclassified"]);

/** Rank correlation over the countries two tables share, allowing different periods (for curated pairs). */
function pairRho(a: Ranking, b: Ranking): { rho: number; n: number } | undefined {
  const left = countryValues(a), right = countryValues(b);
  if (!left || !right) return;
  const codes = [...left.keys()].filter((c) => right.has(c));
  if (codes.length < 20) return;
  const rho = spearman(midranks(codes.map((c) => left.get(c)!), a.order), midranks(codes.map((c) => right.get(c)!), b.order));
  return rho === undefined ? undefined : { rho, n: codes.length };
}

const rho2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2);

/** Words kept as written: acronyms and mixed-case names (GDP, US$, NPISHs, BoP, B-READY, CO₂). */
const KEEP_CASE = /^(?:[A-Z0-9$&.+₂-]{2,}|[A-Z][a-z]*[A-Z][\w$]*)$/;
const smartLower = (t: string) => t.split(" ").map((w) => (KEEP_CASE.test(w.replace(/[(),:;]/g, "")) ? w : w.toLowerCase())).join(" ");

/**
 * The other table's measure as a noun phrase that reads inside a question. Database titles are rewritten, not dropped:
 * "Communications, computer, etc — % of service imports, BoP" → "communications, computer, etc as a share of service imports";
 * "B-READY Business Entry — Pillar 1: Quality of Regulations for Business Entry" → "quality of regulations for business entry";
 * "Employment to population ratio, ages 15-24, female" → "employment to population ratio, ages 15-24 (women)".
 * Pure, exported for scripts/insights-check.mts.
 */
export function questionLabel(o: Ranking): string {
  const s = classifySemantics(o);
  let t = s.confidence >= LOW_CONFIDENCE && s.measure ? s.measure : smartLower(o.short ?? o.title);
  t = t.replace(/\s*\([^()]*\)/g, "")                                     // (GVA), (% gross), (national estimate), (2024)
    .replace(/^(?:WBL|wbl):\s*/, "")
    .replace(/^(?:legal framework|supportive framework|enforcement perceptions),\s*[a-z ]+,\s*/i, "")
    .replace(/^B-READY [^—]+—\s*pillar \d+:\s*/i, "")
    .replace(/^(B-READY [^—]+?)\s+—\s+overall score$/i, "$1 score")
    .replace(/\s+—\s+(?:real|current US\$|count|PPP|nominal)$/i, "")
    .replace(/,\s*(?:PPP|BoP|interpolated)\b/gi, "")
    .replace(/\s+in EU countries$/i, "")
    .replace(/:\s*[^:]*\b(?:19|20)\d\d\b[^:]*$/, "")                       // ": Green500 November 2026" (an edition, not a measure)
    .replace(/,\s*total$/i, "")
    .replace(/^challenge:\s*/i, "difficulty ")
    .replace(/\s+—\s+% of\s+/, " as a share of ")
    .replace(/\s+—\s+/g, ", ")
    .replace(/:\s*([^:,]+)$/, " ($1)")
    .replace(/:\s+/g, ", ")
    .replace(/,\s*(female|male)$/i, (_m, g: string) => ` (${g.toLowerCase() === "female" ? "women" : "men"})`)
    .replace(/^(?:countries with the |countries with )?(?:largest|most|highest|lowest|biggest|top|fastest|richest|leading)\s+/i, "")
    .replace(/\s+,/g, ",").replace(/\s{2,}/g, " ").replace(/[\s,;:—-]+$/, "").trim();
  // Still long: the phrase before its first comma, when that alone names the measure.
  if (t.length > 90) { const head = t.split(",")[0].trim(); if (head.length >= 15) t = head; }
  t ||= smartLower(o.title);
  // A yes/no legal indicator is a statement ("the government provides …"), not a noun: quote it so the question still parses.
  const statement = (/^WBL:/i.test(o.title) && !/\bindex\b|\bscore\b/i.test(t))
    || (/\b(?:is|are|provides?|publishes|focuses|exists?|has|have|allows?|prohibits?|requires?|grants?|enforces?|mandates?|offers?|guarantees?|ensures?)\b/.test(t) && !/\bas a share\b|\bratio\b|\brate\b/.test(t));
  return statement ? `“${t}”` : t;
}

/** The question each relation raises, asked before the answer is known. It names this page's own leaders and the other
 *  table's measure ("The United States is #1 on the total. Where does it stand per person?"), so each card asks about these
 *  data; it states only what this page already shows, never the answer. Generic wording is the fallback for lists without names. */
function questionFor(type: NarrativeEdgeType, r: Ranking, o: Ranking): string {
  const many = rankingEntity(r).many;
  const a = classifySemantics(r), b = classifySemantics(o);
  const rows = ranked(r);
  const say = (x?: (typeof rows)[number]) => x && (x.country && isCountryList(r) ? countryInText(x.name) : x.name);
  const l1 = say(rows[0]);
  // "Antigua and Barbuda and Argentina" cannot be parsed: with an "and" inside either name, only the leader is named.
  const l2 = [l1, say(rows[1])].some((x) => !x || / and /.test(x)) ? undefined : say(rows[1]);
  const at = rows[0] ? `#${rows[0].rank}` : "#1";
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const lab = questionLabel(o);
  // Naming this list's leader on another measure only makes sense when both tables rank the same kind of entry (countries),
  // or for the same series in another period: "Does PlayStation 2 lead on best-selling games?" mixes consoles and games.
  const sameEntries = type === "TEMPORAL_CHANGE" || (isCountryList(r) && isCountryList(o));
  // A quoted yes/no statement is not something to "lead on": ask where the leaders stand on it.
  if (l1 && sameEntries && lab.startsWith("“") && type !== "TEMPORAL_CHANGE") return l2 ? `Where do ${l1} and ${l2} stand on ${lab}?` : `Where does ${l1} stand on ${lab}?`;
  if (l1 && sameEntries) switch (type) {
    case "NORMALIZES": return !a.perCapita && b.perCapita ? `${cap(l1)} is ${at} on the total. Where does it stand per person?`
      : a.perCapita && !b.perCapita ? `${cap(l1)} is ${at} per person. Where does it stand on the total?` : `${cap(l1)} is ${at} here. Does it stay ahead on ${lab}?`;
    case "CONTEXTUALIZES": return `${cap(l1)} is ${at} here. Where does it stand on ${lab}?`;
    case "CONTRASTS": return `Is ${l1} also near the top on ${lab}?`;
    case "COMPLEMENTS": return `Does ${l1} also lead on ${lab}?`;
    case "DECOMPOSES": return `Where does ${l1} stand on ${lab}?`;
    case "CORRELATES": return l2 ? `Are ${l1} and ${l2} also near the top on ${lab}?` : `Is ${l1} also near the top on ${lab}?`;
    case "RANK_REVERSAL": return l2 ? `${cap(l1)} and ${l2} are the first two here. Where do they land on ${lab}?` : `Where does ${l1} land on ${lab}?`;
    case "TEMPORAL_CHANGE": return `Was ${l1} already ${at} in ${period(o)}?`;
  }
  switch (type) {
    case "NORMALIZES": return !a.perCapita && b.perCapita ? "Does the order hold once population is taken out?"
      : a.perCapita && !b.perCapita ? "Which totals sit behind these per-person figures?" : "Does the order hold on another basis?";
    case "CONTEXTUALIZES": return "What should these figures be read against?";
    case "CONTRASTS": return "Does a different measure tell the same story?";
    case "COMPLEMENTS": return `Which ${many} lead from another angle?`;
    case "DECOMPOSES": return "What does the same whole look like from one of its parts?";
    case "CORRELATES": return `Do the same ${many} come out on top elsewhere?`;
    case "RANK_REVERSAL": return "Who moves up and who drops on the other measure?";
    case "TEMPORAL_CHANGE": return `How did this list look in ${period(o)}?`;
  }
}

/** Score order: a different reading of the same subject beats a loose topical link; a correlation needs to be strong to count. */
const BASE: Record<NarrativeEdgeType, number> = {
  RANK_REVERSAL: 10, NORMALIZES: 9, CONTEXTUALIZES: 8, CONTRASTS: 8, TEMPORAL_CHANGE: 7, DECOMPOSES: 7, CORRELATES: 6, COMPLEMENTS: 5,
};

/**
 * Story edges from `r` to the other published rankings in the same scope, strongest first, at most one edge per target
 * (the strongest relation wins). Correlations need 0.6 ≤ |ρ| ≤ 0.9 on at least 30 shared countries and the same period.
 */
export function narrativeEdges(r: Ranking, rankings: Ranking[]): NarrativeEdge[] {
  const best = new Map<string, NarrativeEdge>();
  const add = (e: Omit<NarrativeEdge, "question" | "score"> & { score?: number }) => {
    const score = e.score ?? BASE[e.type];
    const prev = best.get(e.to.id);
    if (!prev || prev.score < score) best.set(e.to.id, { ...e, score, question: questionFor(e.type, r, e.to) });
  };
  const peers = rankings.filter((o) => o.id !== r.id && (o.scope ?? "") === (r.scope ?? ""));
  const anyId = new Map(rankings.map((o) => [o.id, o]));
  const byId = new Map(peers.map((o) => [o.id, o]));
  // Curated pairs: a marked reshuffle is a reversal; otherwise the pair is a change of basis.
  for (const p of RANK_PAIRS) {
    const o = byId.get(p.a === r.id ? p.b : p.b === r.id ? p.a : "");
    if (!o) continue;
    const c = pairRho(r, o);
    if (!c) continue;
    const a = classifySemantics(r), b = classifySemantics(o);
    if (c.rho < 0.5) add({ type: "RANK_REVERSAL", to: o, reason: `${p.question}: the two orders agree only weakly (ρ = ${rho2(c.rho)}, ${c.n} countries)`, basis: c, score: BASE.RANK_REVERSAL + (0.5 - c.rho) });
    // A change of basis (total ↔ per person or share) is a normalisation; other curated pairs are left to the semantic rules.
    else if (isRebasing(p.question, a, b)) add({ type: "NORMALIZES", to: o, reason: p.question, basis: c });
    else add({ type: "COMPLEMENTS", to: o, reason: p.question, basis: c, score: BASE.COMPLEMENTS + 0.5 });
  }
  // Another period of the same series.
  const key = seriesKey(r);
  if (key) for (const o of peers) if (seriesKey(o) === key && period(o) !== period(r)) {
    add({ type: "TEMPORAL_CHANGE", to: o, reason: `The same list for ${period(o)}`, score: BASE.TEMPORAL_CHANGE - Math.abs(o.year - r.year) / 100 });
  }
  if (classifySemantics(r).confidence >= LOW_CONFIDENCE) for (const o of peers) {
    const rel = relationBetween(r, o);
    if (rel) add({ type: CONCEPTUAL[rel.relation] ?? "COMPLEMENTS", to: o, reason: rel.reason, score: BASE[CONCEPTUAL[rel.relation] ?? "COMPLEMENTS"] + rel.score / 10 });
  }
  // Strong rank associations, only where no conceptual link already explains the pairing.
  if (countryValues(r)) for (const o of peers) {
    if (best.has(o.id)) continue;
    const s = classifySemantics(o);
    if (UNCOMPARABLE.has(s.type) || s.confidence < LOW_CONFIDENCE) continue;
    const c = compareRankings(r, o);
    // Near-identical orders (|ρ| > 0.9, e.g. male population vs population) teach nothing new.
    if (!c || c.count < 30 || Math.abs(c.rho) < 0.6 || Math.abs(c.rho) > 0.9) continue;
    // Mostly shared economy size, population or income (src/lib/comparison-score.ts): the pairing says little new.
    // A common factor (GDP, population, income) against a total, or against another factor, is size against size.
    const factor = (x: Ranking) => CONFOUNDERS.some((f) => f.id === x.id);
    if ((factor(r) || factor(o)) && (!classifySemantics(r).ratio && !classifySemantics(o).ratio || (factor(r) && factor(o)))) continue;
    const kept = retainedShare(c.rho, strongestConfounder(r, o, (id) => anyId.get(id), c.rho));
    if (kept < 0.5) continue;
    // A reader learns more from a well-known table in another subject than from a sibling series of the same database,
    // and more from an association that survives once the common factor is held fixed.
    const fresh = (isPopularRanking(o.id) ? 1 : 0) + (o.category !== r.category ? 0.5 : 0) + (s.type !== classifySemantics(r).type ? 0.5 : 0) + kept;
    add({ type: "CORRELATES", to: o, basis: { rho: c.rho, n: c.count }, score: BASE.CORRELATES + Math.abs(c.rho) / 2 + fresh,
      reason: `${c.rho > 0 ? "Similar" : "Opposite"} order on ${c.count} shared countries (ρ = ${rho2(c.rho)}); an association, not a cause` });
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.to.id.localeCompare(b.to.id));
}

/** "Next question" picks: the strongest edges, one per relation type, so three cards ask three different questions. */
export function nextQuestions(edges: NarrativeEdge[], limit = 3): NarrativeEdge[] {
  const out: NarrativeEdge[] = [];
  const types = new Set<NarrativeEdgeType>();
  for (const e of edges) {
    if (out.length >= limit) break;
    if (types.has(e.type)) continue;
    out.push(e);
    types.add(e.type);
  }
  return out;
}

export const NARRATIVE_LABEL: Record<NarrativeEdgeType, string> = {
  NORMALIZES: "Another basis", COMPLEMENTS: "Another angle", CONTRASTS: "The other side", CORRELATES: "Moves together",
  DECOMPOSES: "A part of the whole", CONTEXTUALIZES: "For context", TEMPORAL_CHANGE: "Another year", RANK_REVERSAL: "The order flips",
};
