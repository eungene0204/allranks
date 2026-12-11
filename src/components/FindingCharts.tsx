import type { Insight } from "@/lib/insight-engine";
import type { HistoryLine } from "@/lib/history-insights";
import { formatValue } from "@/lib/format";
import type { Ranking } from "@/lib/types";

// Small charts that draw a home-page finding instead of only stating it: the two values a comparison names as bars, a
// count as dots out of the whole, a change over time as rank lines, two rankings as a rank–rank scatter. Each draws only
// what its sentence says; the entries the sentence names take the accent (--chart-focus), everything else is grey.

type Bar = { label: string; value: number; focus: boolean };

/** Horizontal bars from zero with the value printed at the end: the gap between two figures, read before the sentence. */
function Bars({ bars, ranking }: { bars: Bar[]; ranking: Ranking }) {
  const max = Math.max(...bars.map((b) => b.value));
  if (!(max > 0) || bars.some((b) => b.value < 0)) return null;
  return (
    <span className="fc-bars" role="img" aria-label={bars.map((b) => `${b.label} ${formatValue(ranking, b.value)}`).join(", ")}>
      {bars.map((b) => (
        <span key={b.label} className={b.focus ? "fc-bar on" : "fc-bar"}>
          <span className="fc-bar-label">{b.label}</span>
          <span className="fc-bar-track"><i style={{ width: `${Math.max((b.value / max) * 100, 1.5).toFixed(1)}%` }} /></span>
          <span className="fc-bar-val">{formatValue(ranking, b.value)}</span>
        </span>
      ))}
    </span>
  );
}

/** k of n as a row of dots, the k first and in the accent ("5 of 76 far above the rest"). Above 120 a bar is clearer. */
function Dots({ k, n, label }: { k: number; n: number; label: string }) {
  if (!(n > 0) || k > n) return null;
  if (n > 120) return <span className="fc-share" role="img" aria-label={`${k} of ${n} ${label}`}><i style={{ width: `${(k / n) * 100}%` }} /></span>;
  return (
    <span className="fc-dots" role="img" aria-label={`${k} of ${n} ${label}`}>
      {Array.from({ length: n }, (_, i) => <i key={i} className={i < k ? "on" : undefined} />)}
    </span>
  );
}

/** The chart for one ranking finding (src/lib/insight-engine.ts), from the metrics the sentence was written from. */
export function InsightChart({ insight: x, ranking }: { insight: Insight; ranking: Ranking }) {
  const m = x.metrics;
  const [f0, f1] = x.focus;
  if (m.a !== undefined && m.b !== undefined && f0 && f1) return <Bars ranking={ranking} bars={[{ label: f0, value: m.a, focus: true }, { label: f1, value: m.b, focus: false }]} />;
  if (m.hi !== undefined && m.lo !== undefined && f0 && f1) return <Bars ranking={ranking} bars={[{ label: f0, value: m.hi, focus: true }, { label: f1, value: m.lo, focus: false }]} />;
  if (m.a !== undefined && m.median !== undefined && x.kind !== "typical") return <Bars ranking={ranking} bars={[{ label: f0 ?? "#1", value: m.a, focus: true }, { label: "Median", value: m.median, focus: false }]} />;
  if (m.a !== undefined && m.c !== undefined) return <Bars ranking={ranking} bars={[{ label: "#1", value: m.a, focus: true }, { label: "#3", value: m.c, focus: false }]} />;
  if (m.share !== undefined && m.share > 0 && m.share <= 1) return <Dots k={Math.round(m.share * 100)} n={100} label="per 100 of the total" />;
  if (m.count !== undefined) return <Dots k={m.count} n={ranking.items.length} label={x.figure?.label ?? ""} />;
  if (m.k !== undefined && m.n !== undefined) return <Dots k={m.k} n={m.n} label={x.figure?.label ?? ""} />;
  if (m.yes !== undefined && m.n !== undefined) return <Dots k={m.yes} n={m.n} label="yes" />;
  if (m.negatives !== undefined && m.n !== undefined) return <Dots k={m.negatives} n={m.n} label="below zero" />;
  return null;
}

/**
 * A change-over-time finding (src/lib/history-insights.ts) as a small bump chart: every compared year on the x axis, rank
 * down the y axis (#1 on top), the countries the sentence names in the accent with their first and last rank printed, the
 * rest of the current top ten as grey context. A finding about the median draws the two medians as bars instead.
 */
export function HistoryChart({ insight: x, lines, years, ranking }: { insight: Insight; lines: HistoryLine[]; years: number[]; ranking: Ranking }) {
  const m = x.metrics;
  if (m.m0 !== undefined && m.m1 !== undefined) {
    return <Bars ranking={ranking} bars={[{ label: `${m.from ?? years[0]}`, value: m.m0, focus: false }, { label: `${years.at(-1) ?? ranking.year}`, value: m.m1, focus: true }]} />;
  }
  const focus = lines.filter((l) => x.focus.includes(l.name));
  if (!focus.length || years.length < 2) return null;
  const context = lines.filter((l) => !focus.includes(l) && l.last <= 10);
  const ranks = focus.flatMap((l) => l.ranks).filter((r): r is number => r !== null);
  const maxRank = Math.max(10, ...ranks);
  const W = 260, H = 92, L = 30, R = 30, T = 8, B = 24;
  const px = (i: number) => L + (i / (years.length - 1)) * (W - L - R);
  const py = (rank: number) => T + ((rank - 1) / (maxRank - 1)) * (H - T - B);
  const path = (l: HistoryLine) => l.ranks.map((r, i) => (r === null ? "" : `${i === 0 || l.ranks[i - 1] === null ? "M" : "L"}${px(i).toFixed(1)},${py(r).toFixed(1)}`)).join("");
  const label = focus.map((l) => `${l.name} #${l.ranks.find((r) => r !== null)} to #${l.last}`).join("; ");
  return (
    <svg className="fc-bump" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Rank by year, ${years[0]}–${years.at(-1)}: ${label}`}>
      <line className="fc-grid" x1={L} x2={W - R} y1={py(1)} y2={py(1)} />
      <text className="fc-tick" x={L - 4} y={py(1) + 3} textAnchor="end">#1</text>
      <text className="fc-tick" x={L - 4} y={py(maxRank) + 3} textAnchor="end">#{maxRank}</text>
      {context.map((l) => <path key={l.code} className="fc-line" d={path(l)} />)}
      {focus.map((l) => {
        const firstIdx = l.ranks.findIndex((r) => r !== null);
        return (
          <g key={l.code}>
            <path className="fc-line on" d={path(l)} />
            {firstIdx >= 0 && <circle className="fc-dot on" cx={px(firstIdx)} cy={py(l.ranks[firstIdx]!)} r={2.5} />}
            <circle className="fc-dot on" cx={px(years.length - 1)} cy={py(l.last)} r={3} />
            <text className="fc-end" x={px(years.length - 1) + 5} y={py(l.last) + 3}>#{l.last}</text>
          </g>
        );
      })}
      <text className="fc-tick" x={L} y={H - 3}>{years[0]}</text>
      <text className="fc-tick" x={W - R} y={H - 3} textAnchor="end">{years.at(-1)}</text>
    </svg>
  );
}

/**
 * Two rankings as a rank–rank scatter: one dot per country, higher values to the right and up, faint lines at the middle
 * of each list with the count of countries in each corner. With `breaker`, that country is the one accent dot, labelled,
 * with a hollow ring where the overall pattern would put it.
 */
export function RankScatter({ points, n, xLabel, yLabel, rho, breaker }: {
  points: [number, number][]; n: number; xLabel: string; yLabel: string; rho: number;
  breaker?: { name: string; ra: number; rb: number; expected: number };
}) {
  const W = 260, H = 190, P = 10;
  // Rank 1 = highest value: put it on the right / top so "higher" reads as up and to the right.
  const px = (ra: number) => P + ((n - ra) / (n - 1)) * (W - 2 * P);
  const py = (rb: number) => P + ((rb - 1) / (n - 1)) * (H - 2 * P);
  const mid = (n + 1) / 2;
  const q = { hh: 0, hl: 0, lh: 0, ll: 0 };
  for (const [a, b] of points) {
    if (a === mid || b === mid) continue;
    q[a < mid ? (b < mid ? "hh" : "hl") : b < mid ? "lh" : "ll"]++;
  }
  const strong = rho > 0 ? ["hh", "ll"] : ["hl", "lh"];
  const corner = (k: keyof typeof q, x: number, y: number, anchor: "start" | "end") =>
    <text className={strong.includes(k) ? "fc-corner on" : "fc-corner"} x={x} y={y} textAnchor={anchor}>{q[k]}</text>;
  return (
    <figure className="fc-scatter">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${points.length} countries by rank on ${xLabel} and ${yLabel}${breaker ? `; ${breaker.name} highlighted` : ""}. Corner counts: ${q.hh} high on both, ${q.ll} low on both, ${q.hl + q.lh} high on one only.`}>
        <rect className="fc-frame" x={P} y={P} width={W - 2 * P} height={H - 2 * P} />
        <line className="fc-grid" x1={px(mid)} x2={px(mid)} y1={P} y2={H - P} />
        <line className="fc-grid" x1={P} x2={W - P} y1={py(mid)} y2={py(mid)} />
        {points.map(([a, b], i) => <circle key={i} className="fc-pt" cx={px(a)} cy={py(b)} r={2.2} />)}
        {corner("hh", W - P - 4, P + 12, "end")}{corner("lh", P + 4, P + 12, "start")}
        {corner("hl", W - P - 4, H - P - 4, "end")}{corner("ll", P + 4, H - P - 4, "start")}
        {breaker && <>
          <line className="fc-gap" x1={px(breaker.ra)} x2={px(breaker.ra)} y1={py(breaker.expected)} y2={py(breaker.rb)} />
          <circle className="fc-expected" cx={px(breaker.ra)} cy={py(breaker.expected)} r={4} />
          <circle className="fc-pt on" cx={px(breaker.ra)} cy={py(breaker.rb)} r={4.5} />
          <text className="fc-end" x={px(breaker.ra) + (px(breaker.ra) > W / 2 ? -8 : 8)} y={py(breaker.rb) + 4} textAnchor={px(breaker.ra) > W / 2 ? "end" : "start"}>{breaker.name}</text>
        </>}
      </svg>
      <figcaption>→ higher {xLabel} · ↑ higher {yLabel}{breaker && <> · ○ where the pattern points</>}</figcaption>
    </figure>
  );
}
