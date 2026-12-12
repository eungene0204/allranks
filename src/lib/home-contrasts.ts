import type { Ranking } from "./types";
import { RANK_PAIRS, type RankPair } from "./rank-pair-list.ts";
import { countryValues, midranks, placesOf, spearman } from "./ranking-correlations.ts";
import { flagEmoji, formatValue, ranked } from "./format.ts";
import { measureLabel } from "./cross-insights.ts";

// The home page's contrasts: the hook at the top ("Today's contrast") and the interludes that break the card lists.
// Both come from the hand-picked pairs in rank-pair-list.ts (the same countries measured two ways), so a reader meets one
// surprising number before the directory: a country near the top of one list and far down the other.
// Pure (no server-only imports) so scripts/home-contrasts-check.mts can recompute every number.

export type ContrastCountry = { code: string; name: string; flag: string };

export type Contrast = {
  pair: RankPair;
  /** `a` is the list the country leads; `b` the one it sits far down. */
  a: Ranking; b: Ranking;
  labelA: string; labelB: string;
  /** Countries listed in both tables for the compared periods; ranks below are recounted inside this sample. */
  n: number;
  country: ContrastCountry;
  ra: number; rb: number;
  va: string; vb: string;
  /** Set when the pair deliberately compares two periods (a price snapshot vs an annual figure). */
  periods?: [string, string];
  /** Every shared country's [rank on a, rank on b], for the slope chart's grey context. */
  points: [number, number][];
  score: number;
};

/** Two lists of the same countries whose #1s differ: "the United States leads one, Luxembourg the other". */
export type LeaderSplit = {
  pair: RankPair; a: Ranking; b: Ranking; labelA: string; labelB: string;
  leaderA: ContrastCountry; leaderB: ContrastCountry;
  /** Where each list's leader sits in the other list (recounted inside the shared sample). */
  leaderAOnB: number; leaderBOnA: number; n: number;
};

const period = (r: Ranking) => String(r.asOf ?? r.year);
const lookupIn = (rankings: Ranking[]) => {
  const byId = new Map(rankings.map((r) => [r.id, r]));
  return (id: string) => byId.get(id);
};

type Shared = { pair: RankPair; x: Ranking; y: Ranking; labelX: string; labelY: string; codes: string[]; rx: number[]; ry: number[]; rho: number; periods?: [string, string] };

/** The two measures' names in a sentence; when both read the same ("military spending"), each gets its unit. */
function labels(x: Ranking, y: Ranking): [string, string] {
  const [lx, ly] = [measureLabel(x), measureLabel(y)];
  return lx === ly && x.unit && y.unit && x.unit !== y.unit ? [`${lx} (${x.unit})`, `${ly} (${y.unit})`] : [lx, ly];
}

/** Each pair's shared sample with ranks recounted inside it; pairs with different periods only when marked mixedPeriods. */
function sharedSamples(rankings: Ranking[]): Shared[] {
  const get = lookupIn(rankings);
  const out: Shared[] = [];
  for (const pair of RANK_PAIRS) {
    const x = get(pair.a), y = get(pair.b);
    if (!x || !y || x.scope || y.scope) continue;
    const samePeriod = period(x) === period(y);
    if (!samePeriod && !pair.mixedPeriods) continue;
    const mx = countryValues(x), my = countryValues(y);
    if (!mx || !my) continue;
    const codes = [...mx.keys()].filter((c) => my.has(c)).sort();
    if (codes.length < 40) continue;
    // Positions by value, highest = #1 in both lists, recounted inside the shared sample (ties share an average).
    const rx = midranks(codes.map((c) => mx.get(c)!), "desc"), ry = midranks(codes.map((c) => my.get(c)!), "desc");
    const [labelX, labelY] = labels(x, y);
    out.push({ pair, x, y, labelX, labelY, codes, rx, ry, rho: spearman(rx, ry) ?? 0, periods: samePeriod ? undefined : [period(x), period(y)] });
  }
  return out;
}

const country = (code: string, name: (code: string) => string | undefined): ContrastCountry => ({ code, name: name(code) ?? code, flag: flagEmoji(code) });

/**
 * Every pair's strongest contrast, best first: a country in the top 5 of one list (an untied, whole position) that sits in
 * the bottom 60% of the other. Score = the gap as a share of the sample, so 3 → 150 of 160 outranks 2 → 40 of 160.
 * Only pairs whose two measures rise together or are unrelated across countries (Spearman's ρ ≥ 0): when they usually move
 * in opposite directions (unemployment vs labour-force participation) a country high on one and low on the other is the
 * pattern, not a surprise.
 */
export function homeContrasts(rankings: Ranking[], name: (code: string) => string | undefined): Contrast[] {
  const out: Contrast[] = [];
  for (const s of sharedSamples(rankings)) {
    if (s.rho < 0) continue;
    const n = s.codes.length;
    let best: Contrast | undefined;
    // Both directions: the country can lead either list of the pair.
    for (const [a, b, labelA, labelB, ra, rb, periods] of [[s.x, s.y, s.labelX, s.labelY, s.rx, s.ry, s.periods], [s.y, s.x, s.labelY, s.labelX, s.ry, s.rx, s.periods && [s.periods[1], s.periods[0]]]] as const) {
      const va = countryValues(a)!, vb = countryValues(b)!;
      const pa = placesOf(s.codes.map((c) => va.get(c)!)), pb = placesOf(s.codes.map((c) => vb.get(c)!));
      s.codes.forEach((code, i) => {
        // Untied on both lists: the average position is the place itself.
        if (ra[i] > 5 || ra[i] !== pa[i] || rb[i] !== pb[i] || rb[i] <= n * 0.4) return;
        const score = Math.round(((rb[i] - ra[i]) / n) * 1000) / 1000;
        if (best && best.score >= score) return;
        best = { pair: s.pair, a, b, labelA, labelB, n, country: country(code, name),
          ra: ra[i], rb: rb[i], va: formatValue(a, va.get(code)!), vb: formatValue(b, vb.get(code)!),
          periods: periods ? [periods[0], periods[1]] : undefined,
          points: s.codes.map((_, k): [number, number] => [ra[k], rb[k]]), score };
      });
    }
    if (best) out.push(best);
  }
  return out.sort((p, q) => q.score - p.score || p.a.id.localeCompare(q.a.id));
}

/** Pairs whose two lists have different #1s (each list's own #1, which must also be in the shared sample). */
export function leaderSplits(rankings: Ranking[], name: (code: string) => string | undefined): LeaderSplit[] {
  const out: LeaderSplit[] = [];
  for (const s of sharedSamples(rankings)) {
    const top = (r: Ranking) => ranked(r).filter((e) => e.country);
    const [ta, tb] = [top(s.x), top(s.y)];
    // A tie at #1 has no single leader to name.
    if (ta.length < 2 || tb.length < 2 || ta[1].rank === 1 || tb[1].rank === 1) continue;
    const la = ta[0].country!, lb = tb[0].country!;
    const ia = s.codes.indexOf(la), ib = s.codes.indexOf(lb);
    if (la === lb || ia < 0 || ib < 0) continue;
    out.push({ pair: s.pair, a: s.x, b: s.y, labelA: s.labelX, labelB: s.labelY,
      leaderA: country(la, name), leaderB: country(lb, name), leaderAOnB: placesOf(s.codes.map((c) => countryValues(s.y)!.get(c)!))[ia], leaderBOnA: placesOf(s.codes.map((c) => countryValues(s.x)!.get(c)!))[ib], n: s.codes.length });
  }
  // The further each leader falls in the other list, the stronger the split.
  return out.sort((p, q) => (q.leaderAOnB + q.leaderBOnA) / q.n - (p.leaderAOnB + p.leaderBOnA) / p.n || p.a.id.localeCompare(q.a.id));
}

/** Rotate a list by day number (days since the epoch), so the front page changes daily but stays stable within a day. */
export function rotate<T>(list: T[], day: string, offset = 0): T[] {
  if (!list.length) return list;
  const k = (Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) + offset) % list.length;
  return [...list.slice(k), ...list.slice(0, k)];
}

/**
 * The home page's picks for one day: the hook, a question interlude and two leader splits, with no ranking used twice
 * across them and none of the rankings in `exclude` (the featured story's and the story strip's).
 * The hook rotates among the strongest contrasts (score ≥ 0.6) so the first screen always leads with a sharp one.
 */
export function homeContrastPicks(rankings: Ranking[], name: (code: string) => string | undefined, day: string, exclude: string[] = []) {
  const used = new Set(exclude);
  const free = (...ids: string[]) => ids.every((id) => !used.has(id));
  const take = (...ids: string[]) => ids.forEach((id) => used.add(id));
  const contrasts = homeContrasts(rankings, name);
  const strong = contrasts.filter((c) => c.score >= 0.6);
  const hook = rotate(strong.length ? strong : contrasts, day).find((c) => free(c.a.id, c.b.id));
  if (hook) take(hook.a.id, hook.b.id);
  const question = rotate(contrasts, day, 3).find((c) => free(c.a.id, c.b.id) && c.country.code !== hook?.country.code);
  if (question) take(question.a.id, question.b.id);
  const splits: LeaderSplit[] = [];
  for (const s of rotate(leaderSplits(rankings, name), day)) {
    if (splits.length === 2) break;
    if (!free(s.a.id, s.b.id)) continue;
    splits.push(s); take(s.a.id, s.b.id);
  }
  return { hook, question, splits };
}
