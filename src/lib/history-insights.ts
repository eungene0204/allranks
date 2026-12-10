import { formatChange, parseFormatted } from "./format.ts";
import { headlineValue, quantile, times, type Insight } from "./insight-engine.ts";
import type { Ranking } from "./types";
import { rankChangeFit, rankMovesMeaningful } from "./change-fit.ts";

// Change-over-time findings for rankings whose source publishes an annual series (World Bank, Our World in Data).
// Pure: the caller supplies the series (src/lib/ranking-history.ts `annualSeries`), so scripts/insights-check.mts can run it too.
//
// Comparability rules (requirement 11): positions are recounted among the countries listed in this table that have a value in
// *both* compared years, so a country entering or leaving the source's coverage cannot move anyone; the baseline year must cover
// at least 80% of those countries; ranks and values are reported separately ("climbed from #12 to #4", "the median rose 23%").

export type Series = Map<number, Map<string, number>>;
export type HistoryLine = { code: string; name: string; ranks: (number | null)[]; first: number | null; last: number };
export type HistoryStory = {
  /** First and last compared years. */
  from: number; to: number;
  years: number[];
  /** Countries compared (listed here, with a value in both end years). */
  count: number;
  insights: Insight[];
  /** Bump-chart lines (one rank per entry of `years`, which holds only years where every compared country has a value): the current top 10 within the compared sample plus any country a finding names, rank per year (null where the year lacks the country). */
  lines: HistoryLine[];
};

const STRENGTH = 0.12;
const score = (i: Omit<Insight, "score">): Insight => ({ ...i, score: Math.round((i.weight + STRENGTH * Math.max(0, Math.min(1, i.strength))) * 1000) / 1000 });
const NO_LEVEL_CHANGE = /growth|change|increase|decrease|decline|inflation|interest|yield|return|balance/i;

/** Positions within `codes` for one year's values: listed in name order within a tie, sharing the tie's rank. */
export function positions(values: Map<string, number>, codes: string[], order: Ranking["order"], name: (c: string) => string) {
  const sorted = codes.filter((c) => values.has(c)).sort((a, b) =>
    (order === "asc" ? values.get(a)! - values.get(b)! : values.get(b)! - values.get(a)!) || name(a).localeCompare(name(b)));
  // Equal values share a competition rank (1, 1, 3), like the table (src/lib/format.ts `ranked`).
  const out = new Map<string, number>();
  sorted.forEach((c, i) => out.set(c, i > 0 && values.get(c) === values.get(sorted[i - 1]) ? out.get(sorted[i - 1])! : i + 1));
  return out;
}

const median = (vs: number[]) => {
  const s = [...vs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function historyStory(r: Ranking, byYear: Series, scale: number, name: (code: string) => string, span = 10): HistoryStory | null {
  const now = byYear.get(r.year);
  if (!now) return null;
  const listed = r.items.flatMap((i) => (i.country && now.has(i.country) ? [i.country] : []));
  if (listed.length < 20) return null;
  // The earliest year within `span` that still covers 80% of today's listed countries.
  let from = 0;
  for (let y = r.year - span; y <= r.year - 3; y++) {
    const then = byYear.get(y);
    if (then && listed.filter((c) => then.has(c)).length >= 0.8 * listed.length) { from = y; break; }
  }
  if (!from) return null;
  const then = byYear.get(from)!;
  const codes = listed.filter((c) => then.has(c));
  const n = codes.length;
  const pNow = positions(now, codes, r.order, name), pThen = positions(then, codes, r.order, name);
  // Only years in which every compared country has a value: a partial year would rank a different set of countries.
  const years = [...byYear.keys()].filter((y) => y >= from && y <= r.year && codes.every((c) => byYear.get(y)!.has(c))).sort((a, b) => a - b);
  const asc = r.order === "asc";
  const fmt = (v: number) => headlineValue(r, v * scale);
  const out: Insight[] = [];
  const top = (p: Map<string, number>) => [...p].find(([, k]) => k === 1)![0];
  const leadNow = top(pNow), leadThen = top(pThen);
  // A #1 that only sorts first by name (several share the top value) has not "led" anything.
  const clearTop = (v: Map<string, number>, p: Map<string, number>) => {
    return [...p.values()].filter((k) => k === 1).length === 1;
  };
  const clearLead = clearTop(now, pNow) && clearTop(then, pThen);

  // Findings about positions (a new #1, climbers, fallers, turnover) only where a move means something for this measure and
  // the order is stable enough between the years for a move to be a signal (src/lib/change-fit.ts).
  // A measure whose positions carry no story (growth rates, yes/no codes, projections, net flows…) gets no change section: it is
  // drawn as a rank chart. Where the measure fits but the order barely moved or reshuffled, only the position findings are dropped.
  if (!rankChangeFit(r).ok) return null;
  if (rankMovesMeaningful(pThen, pNow).ok) {
    // 1. A new #1.
    if (clearLead && leadNow !== leadThen) out.push(score({ kind: "lead-change",
      text: `${name(leadNow)} has overtaken ${name(leadThen)} for the ${asc ? "lowest value" : "top spot"} since ${from}; ${name(leadThen)} is now #${pNow.get(leadThen)}`,
      focus: [name(leadNow), name(leadThen)], figure: { value: `#${pThen.get(leadNow)} → #1`, caption: `${name(leadNow)}, ${from} to ${r.year}`, label: `rank since ${from}` },
      metrics: { from, nowRankOfOldLeader: pNow.get(leadThen)!, thenRankOfNewLeader: pThen.get(leadNow)!, n }, weight: 0.9, strength: pThen.get(leadNow)! / 10 }));
    else if (clearLead) {
      // The same leader in every compared year (each year recounted within the same sample).
      const always = years.every((y) => {
        const v = byYear.get(y)!, p = positions(v, codes, r.order, name);
        return clearTop(v, p) && top(p) === leadNow;
      });
      if (always && years.length >= 5) out.push(score({ kind: "lead-held", text: `${name(leadNow)} has been #1 in every year since ${from}`,
        focus: [name(leadNow)], metrics: { from, years: years.length, n }, weight: 0.45, strength: years.length / 11 }));
    }
    // 2. Biggest climber into today's top 20, and biggest faller out of the old top 20.
    const moves = codes.map((c) => ({ c, up: pThen.get(c)! - pNow.get(c)! }));
    const climber = moves.filter((m) => pNow.get(m.c)! <= 20).sort((a, b) => b.up - a.up || pNow.get(a.c)! - pNow.get(b.c)!)[0];
    if (climber && climber.up >= 5) out.push(score({ kind: "climber",
      text: `${name(climber.c)} climbed from #${pThen.get(climber.c)} to #${pNow.get(climber.c)} since ${from}, the biggest rise into the top 20`,
      focus: [name(climber.c)], figure: { value: `▲${climber.up}`, caption: `places for ${name(climber.c)} since ${from}`, label: `places up since ${from}` },
      metrics: { from, then: pThen.get(climber.c)!, now: pNow.get(climber.c)!, n }, weight: 0.72, strength: climber.up / 30 }));
    const faller = moves.filter((m) => pThen.get(m.c)! <= 20).sort((a, b) => a.up - b.up || pThen.get(a.c)! - pThen.get(b.c)!)[0];
    if (faller && faller.up <= -5) out.push(score({ kind: "faller",
      text: `${name(faller.c)} fell from #${pThen.get(faller.c)} to #${pNow.get(faller.c)} since ${from}, the biggest drop from the top 20`,
      focus: [name(faller.c)], figure: { value: `▼${-faller.up}`, caption: `places for ${name(faller.c)} since ${from}`, label: `places down since ${from}` },
      metrics: { from, then: pThen.get(faller.c)!, now: pNow.get(faller.c)!, n }, weight: 0.68, strength: -faller.up / 30 }));
    // 2b. A rise and a drop in the same window are one finding, drawn in two colours: the reader sees both lines at once, and the
    // larger story (a fall from the top) is never left grey behind a climb from far down.
    const up = out.find((i) => i.kind === "climber"), down = out.find((i) => i.kind === "faller");
    if (up && down) {
      out.splice(out.indexOf(up), 1); out.splice(out.indexOf(down), 1);
      out.push(score({ kind: "movers",
        text: `${up.focus[0]} climbed from #${up.metrics.then} to #${up.metrics.now} since ${from}, while ${down.focus[0]} fell from #${down.metrics.then} to #${down.metrics.now}`,
        focus: [up.focus[0], down.focus[0]], tone: { [up.focus[0]]: "up", [down.focus[0]]: "down" },
        figure: { value: `▲${up.metrics.then - up.metrics.now} ▼${down.metrics.now - down.metrics.then}`, caption: `biggest rise and drop since ${from}`, label: "places up / down" },
        metrics: { from, upThen: up.metrics.then, upNow: up.metrics.now, downThen: down.metrics.then, downNow: down.metrics.now, n },
        weight: Math.max(up.weight, down.weight) + 0.04, strength: Math.max(up.strength, down.strength) }));
    }
    // 3. Turnover of the top 10.
    const newcomers = codes.filter((c) => pNow.get(c)! <= 10 && pThen.get(c)! > 10);
    if (newcomers.length >= 4) out.push(score({ kind: "turnover",
      text: `${newcomers.length} of today’s ${asc ? "10 lowest" : "top 10"} were outside it in ${from}`,
      focus: newcomers.slice(0, 3).map(name), figure: { value: `${newcomers.length} of 10`, caption: `new to the ${asc ? "lowest 10" : "top 10"} since ${from}`, label: `new in top 10` },
      metrics: { from, newcomers: newcomers.length }, weight: 0.6, strength: newcomers.length / 10 }));
  }
  // 4. How the typical value moved (values, not ranks). Growth rates and balances have no meaningful "level" to compare.
  if (!NO_LEVEL_CHANGE.test(`${r.title} ${r.unit}`)) {
    const m0 = median(codes.map((c) => then.get(c)!)), m1 = median(codes.map((c) => now.get(c)!));
    const percent = r.suffix.trim() === "%" || /score|index|rank/i.test(`${r.unit} ${r.title}`);
    if (m0 !== m1 && (percent || m0 > 0)) {
      // The two values are printed with enough digits that a reader can recompute the change from them (format.ts formatChange);
      // a change in points is the difference of the printed values.
      const [s0, s1] = percent ? [fmt(m0), fmt(m1)] : formatChange(r, m0 * scale, m1 * scale);
      const change = percent ? Math.abs(parseFormatted(s1) - parseFormatted(s0)) : Math.abs(m1 / m0 - 1) * 100;
      const moved = percent ? `${headlineValue({ ...r, prefix: "", suffix: "" }, change)}${r.suffix.trim() === "%" ? " points" : ""}` : `${Math.round(change)}%`;
      if (percent ? change > 0 : change >= 5) out.push(score({ kind: "median-trend",
        text: `The median ${m1 > m0 ? "rose" : "fell"} from ${s0} to ${s1} (${m1 > m0 ? "+" : "−"}${moved}) between ${from} and ${r.year}`,
        focus: [], figure: { value: `${m1 > m0 ? "+" : "−"}${moved}`, caption: `median change, ${from}–${r.year}`, label: "change in median" },
        metrics: { from, m0: m0 * scale, m1: m1 * scale, n }, weight: 0.55, strength: percent ? 0.3 : Math.min(1, change / 100) }));
    }
  }
  // 5. Convergence or divergence: did the gap between the high and low ends of the list (90th vs 10th percentile, same countries)
  // narrow or widen? Quantities with a meaningful zero compare the ratio; percentages, scores and growth rates compare the gap.
  {
    const ends = (v: Map<string, number>) => { const xs = codes.map((c) => v.get(c)!).sort((a, b) => a - b); return [quantile(xs, 0.1), quantile(xs, 0.9)] as const; };
    const [lo0, hi0] = ends(then), [lo1, hi1] = ends(now);
    const ratioScale = !NO_LEVEL_CHANGE.test(`${r.title} ${r.unit}`) && r.suffix.trim() !== "%" && !/score|index|rank/i.test(`${r.unit} ${r.title}`) && lo0 > 0 && lo1 > 0;
    const g0 = ratioScale ? hi0 / lo0 : hi0 - lo0, g1 = ratioScale ? hi1 / lo1 : hi1 - lo1;
    const rel = g0 > 0 ? g1 / g0 - 1 : 0;
    if (g0 > 0 && Math.abs(rel) >= 0.2 && (!ratioScale || g0 >= 1.2)) {
      const narrowed = rel < 0;
      const describe = (g: number) => (ratioScale ? `${times(g)} times` : r.suffix.trim() === "%" ? `${headlineValue({ ...r, prefix: "", suffix: "" }, g * scale)} percentage points` : headlineValue(r, g * scale));
      out.push(score({ kind: narrowed ? "convergence" : "divergence",
        text: ratioScale
          ? `The gap has ${narrowed ? "narrowed" : "widened"}: in ${from} the country at the 90th percentile had ${describe(g0)} the value at the 10th; in ${r.year}, ${describe(g1)}`
          : `The spread between the top and bottom tenth ${narrowed ? "narrowed" : "widened"} from ${describe(g0)} in ${from} to ${describe(g1)} in ${r.year}`,
        focus: [], figure: { value: `${narrowed ? "−" : "+"}${Math.round(Math.abs(rel) * 100)}%`, caption: `gap between top and bottom tenth, ${from}–${r.year}`, label: "top–bottom gap" },
        metrics: { from, g0, g1, ratio: ratioScale ? 1 : 0, n }, weight: 0.66, strength: Math.min(1, Math.abs(rel)) }));
    }
  }
  // 6. Turning point: the median rose then fell (or the reverse), each leg at least 5% of the level, over years every country reports.
  if (!NO_LEVEL_CHANGE.test(`${r.title} ${r.unit}`) && years.length >= 5) {
    const med = years.map((y) => median(codes.map((c) => byYear.get(y)!.get(c)!)));
    const peak = med.indexOf(Math.max(...med)), trough = med.indexOf(Math.min(...med));
    const turn = [peak, trough].find((i) => i > 0 && i < med.length - 1);
    if (turn !== undefined && med[turn] !== 0) {
      const up = turn === peak;
      const leg1 = Math.abs(med[turn] - med[0]) / Math.abs(med[turn]), leg2 = Math.abs(med.at(-1)! - med[turn]) / Math.abs(med[turn]);
      if (leg1 >= 0.05 && leg2 >= 0.05) out.push(score({ kind: "turning-point",
        text: `The median ${up ? "peaked" : "bottomed out"} in ${years[turn]} at ${fmt(med[turn])}, after ${up ? "rising" : "falling"} from ${fmt(med[0])} in ${years[0]}; it is ${fmt(med.at(-1)!)} in ${r.year}`,
        focus: [], figure: { value: String(years[turn]), caption: `the year the median ${up ? "peaked" : "bottomed out"}`, label: `median ${up ? "peak" : "low"}` },
        metrics: { from: years[0], turnYear: years[turn], mTurn: med[turn] * scale, n }, weight: 0.62, strength: Math.min(1, (leg1 + leg2) * 2) }));
    }
  }
  // The current top 10, plus every country a finding names (a climber into #17 needs its own line to be highlighted).
  const named = new Set(out.flatMap((i) => i.focus));
  const order = [...pNow].sort((a, b) => a[1] - b[1]).filter(([c, k]) => k <= 10 || named.has(name(c))).map(([c]) => c);
  const rankByYear = new Map(years.map((y) => [y, positions(byYear.get(y)!, codes, r.order, name)] as const));
  const lines = order.map((c) => {
    const ranks = years.map((y) => rankByYear.get(y)?.get(c) ?? null);
    return { code: c, name: name(c), ranks, first: ranks[0], last: pNow.get(c)! };
  });
  return { from, to: r.year, years, count: n, insights: out.sort((a, b) => b.score - a.score), lines };
}

export type HistorySection = {
  /** The section leads the page (right under the hook) when its best finding outscores the snapshot headline. */
  lead: boolean;
  /** The section's <h2>: always the conclusion the chart shows, never a topic label. */
  title: string;
  /** Lines the chart colours for that conclusion (the rest stay grey), and their colour when a rise and a drop are shown together. */
  focus: string[];
  tone?: Record<string, "up" | "down">;
  /** Findings to step through (the first is the title's). */
  steps: Insight[];
};

/** Title, highlighted lines and steps of the change-over-time section, from one place (src/components/RankingHistoryStory.tsx). */
export function historySection(h: HistoryStory, headlineScore: number): HistorySection | null {
  const [best] = h.insights;
  if (!best) return null;
  const steps = h.insights.filter((i) => i.score >= 0.5).slice(0, 4);
  return { lead: best.score > headlineScore, title: best.text, focus: best.focus, tone: best.tone, steps: steps.length ? steps : [best] };
}
