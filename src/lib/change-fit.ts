import { editorialProfile } from "./editorial-profiles.ts";
import { classifySemantics, type SemanticType } from "./semantics.ts";
import type { Ranking } from "./types";

// Whether "who moved up and down" is a story for this ranking (src/components/RankingMovers.tsx and the rank findings of
// src/lib/history-insights.ts). Pure, so scripts can audit it. Two gates:
//   1. The measure (before any data is fetched): a change in position has to mean something for this kind of number.
//   2. The data (once both years are known): positions must be stable enough that a move is a signal, and something must move.

/** Positions that carry no story from one year to the next. */
const NO_RANK_CHANGE: Partial<Record<SemanticType, string>> = {
  "binary-indicator": "yes/no values: positions are ties",
  "local-currency-amount": "amounts in national currencies cannot be ranked against each other",
  "projection": "projections are modelled, not observed, so a move is a change of assumptions",
  "rank-order": "an editorial order, not a measured value",
  "geographic-area": "areas and physical geography barely change",
  "growth-rate": "the value is already a change: a growth rate’s position reshuffles every year",
  "rate-of-change": "the value is already a change: its position reshuffles every year",
};
const NET_FLOWS = new Set<SemanticType>(["investment-flow", "net-balance", "money-flow"]);
const NO_LEAGUE = new Set(["local-currency", "binary", "p-value", "projection"]);
/** Titles that are a change or a projection even when the classifier files them elsewhere. */
const CHANGE_TITLE = /\bgrowth\b|annual %|% change|\bchange in\b|projection|projected|forecast/i;

export type ChangeFit = { ok: boolean; reason: string };

export function rankChangeFit(r: Ranking): ChangeFit {
  const sem = classifySemantics(r);
  const why = NO_RANK_CHANGE[sem.type];
  if (why) return { ok: false, reason: why };
  if (NO_LEAGUE.has(editorialProfile(r).id)) return { ok: false, reason: `values are not comparable as a league (${editorialProfile(r).id})` };
  if (CHANGE_TITLE.test(`${r.title} ${r.unit}`)) return { ok: false, reason: "the title or unit names a change or a projection" };
  // Net flows and balances that cross zero (FDI, current accounts) jump dozens of places on one transaction or financial transfer.
  if (NET_FLOWS.has(sem.type) && r.items.some((i) => i.value < 0)) return { ok: false, reason: "net flows that swing across zero: positions jump on single transactions" };
  // Scores on a coarse scale (ratings in half points, legal checklists) tie so often that a "move" is mostly tie-breaking.
  const values = r.items.map((i) => i.value);
  if (values.length && new Set(values).size < 0.6 * values.length) return { ok: false, reason: "too many tied values for positions to move meaningfully" };
  return { ok: true, reason: "" };
}

/** Spearman correlation of two position maps over their shared keys (positions are already ranks). */
function positionCorrelation(a: Map<string, number>, b: Map<string, number>) {
  const keys = [...a.keys()].filter((k) => b.has(k));
  const n = keys.length;
  if (n < 3) return 1;
  const xs = keys.map((k) => a.get(k)!), ys = keys.map((k) => b.get(k)!);
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 1;
}

/** Below this, the order reshuffles between the two years and the biggest "movers" are mostly noise. */
export const MIN_POSITION_CORRELATION = 0.6;
/** A move smaller than this many places is not worth a section. */
export const MIN_MOVE = 3;

export function rankMovesMeaningful(then: Map<string, number>, now: Map<string, number>): ChangeFit & { rho: number } {
  const rho = positionCorrelation(then, now);
  if (rho < MIN_POSITION_CORRELATION) return { ok: false, rho, reason: `positions reshuffle between the years (ρ = ${rho.toFixed(2)})` };
  const biggest = Math.max(0, ...[...now].map(([k, p]) => then.has(k) ? Math.abs(then.get(k)! - p) : 0));
  if (biggest < MIN_MOVE) return { ok: false, rho, reason: `no country moved ${MIN_MOVE} or more places` };
  return { ok: true, rho, reason: "" };
}
