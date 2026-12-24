"use client";

import { useEffect, useRef, useState } from "react";
import { useNearViewport } from "./useNearViewport";
import { formatValue, parseFormatted, type NumberFormat } from "@/lib/format";
import type { HistoryPoint, RankingHistory as HistoryResponse } from "@/lib/ranking-history";
import type { Ranking } from "@/lib/types";

type Props = {
  id: string;
  title: string;
  order: Ranking["order"];
  format: NumberFormat;
  /** What the value is, for the title ("private AI investment"); null when it cannot be named safely. */
  measure?: string | null;
  defaultCountry: string;
  countries: { code: string; name: string }[];
};

export default function RankingHistory({ id, title, order, format, measure, defaultCountry, countries }: Props) {
  const {ref, ready} = useNearViewport();
  const [country, setCountry] = useState(defaultCountry);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const cache = useRef(new Map<string, HistoryResponse>());

  useEffect(() => {
    if (!ready || !country) return;
    const cached = cache.current.get(country);
    if (cached) { setHistory(cached); setStatus("ready"); return; }
    const controller = new AbortController();
    // Keep the previous country's chart on screen (dimmed) until the new series arrives.
    setStatus("loading");
    fetch(`/api/ranking-history/${encodeURIComponent(id)}?country=${encodeURIComponent(country)}`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error("Unavailable"); return response.json() as Promise<HistoryResponse>; })
      .then((data) => { cache.current.set(country, data); setHistory(data); setStatus("ready"); })
      .catch(() => { if (!controller.signal.aborted) { setHistory(null); setStatus("error"); } });
    return () => controller.abort();
  }, [id, country, ready]);

  const points = history?.points ?? [];
  const { points: target, ticks } = chartLayout(points);
  const shown = useTweenedPoints(target);
  const selectedName = countries.find((entry) => entry.code === country)?.name ?? country;

  return (
    <section ref={ref} className="ranking-history" aria-labelledby="ranking-history-title">
      <div className="ranking-history-heading">
        {/* The title is the selected country's latest change, from the printed values; the generic label stays as the kicker. */}
        <div><p className="ranking-history-kicker">Year-by-year change</p><h2 id="ranking-history-title">{points.length >= 2 ? seriesHeadline(selectedName, measure ?? null, points, format) : `${selectedName}, year by year`}</h2><p>Compare values and rank for the same indicator in the source’s annual series.</p></div>
        <label>Country or territory <select value={country} onChange={(event) => setCountry(event.target.value)}>{countries.map((entry) => <option key={entry.code} value={entry.code}>{entry.name}</option>)}</select></label>
      </div>
      {status === "loading" && !history && <p className="ranking-history-status" role="status">{ready ? "Loading annual data…" : "Annual data loads when this chart is in view."}</p>}
      {status === "error" && <p className="ranking-history-status" role="status">Annual data is unavailable for this selection. Check the source for earlier observations.</p>}
      {status === "ready" && points.length < 2 && <p className="ranking-history-status">The source has fewer than two comparable years for {selectedName}.</p>}
      {status !== "error" && points.length >= 2 && (
        <div className="ranking-history-body" data-loading={status === "loading" || undefined} aria-busy={status === "loading"}>
          <div className="ranking-history-chart" role="img" aria-label={`${title}: value for ${selectedName} from ${points[0].year} to ${points.at(-1)!.year}`}>
            {/* y-axis: at least three labelled values, so the line's height can be read. */}
            <div className="ranking-history-ticks" aria-hidden="true">{ticks.map((t) => <span key={t.value} style={{ top: `calc(${t.y} * (100% - 20px) / 100)` }}>{formatValue(format, t.value)}</span>)}</div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {ticks.map((t) => <line key={t.value} className="grid" x1={0} x2={100} y1={t.y} y2={t.y} />)}
              <polyline points={shown.map((point) => `${point.x},${point.y}`).join(" ")} />
            </svg>
            {/* Dots are HTML so they stay round while the SVG stretches to the container. */}
            <div className="ranking-history-dots">{shown.map((point) => <span key={point.year} style={{ left: `${point.x}%`, top: `${point.y}%` }} />)}</div>
            <div className="ranking-history-chart-labels"><span>{points[0].year}</span><span>{points.at(-1)!.year}</span></div>
          </div>
          <div className="ranking-history-scroll"><table>
            <thead><tr><th scope="col">Year</th><th scope="col">Value</th><th scope="col">Rank</th><th scope="col">Change from prior year</th></tr></thead>
            <tbody>{points.map((point, index) => {
              const previous: HistoryPoint | undefined = points[index - 1];
              const contiguous = previous && point.year === previous.year + 1;
              const rankChange = contiguous ? previous.rank - point.rank : 0;
              return <tr key={point.year}>
                <th scope="row">{point.year}</th>
                <td>{formatValue(format, point.value)}</td>
                <td>#{point.rank} of {point.count}</td>
                <td>{contiguous ? `${rankChange > 0 ? "↑ " : rankChange < 0 ? "↓ " : "→ "}${Math.abs(rankChange)} places` : "—"}</td>
              </tr>;
            })}</tbody>
          </table></div>
          <p className="ranking-history-note">Line = value; rank compares countries with data in each year ({order === "asc" ? "lower" : "higher"} values rank first). Rank changes are shown only for consecutive years. Source values can be revised after this ranking’s snapshot{history?.revised ? "; the saved snapshot differs from the annual series" : ""}. <a href={history!.source} target="_blank" rel="noopener noreferrer">Annual source data ↗</a></p>
        </div>
      )}
    </section>
  );
}

type ChartPoint = { year: number; x: number; y: number };

const niceStep = (raw: number) => {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
};

/** Points in a 0–100 box, on a value axis widened to round ticks (at least three) so the gridlines and labels line up. */
function chartLayout(points: HistoryPoint[]): { points: ChartPoint[]; ticks: { value: number; y: number }[] } {
  if (!points.length) return { points: [], ticks: [] };
  const values = points.map((point) => point.value);
  const min = Math.min(...values), max = Math.max(...values);
  let step = niceStep((max - min || Math.abs(max) || 1) / 3);
  let lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  if ((hi - lo) / step < 2) { step /= 2; lo = Math.floor(min / step) * step; hi = Math.ceil(max / step) * step; }
  if (hi === lo) hi = lo + step;
  const y = (v: number) => 92 - ((v - lo) / (hi - lo)) * 84;
  const ticks: { value: number; y: number }[] = [];
  for (let v = lo; v <= hi + step * 1e-9; v += step) ticks.push({ value: +v.toPrecision(12), y: y(v) });
  return {
    points: points.map((point, index) => ({ year: point.year, x: 3 + (index / Math.max(points.length - 1, 1)) * 94, y: y(point.value) })),
    ticks,
  };
}

/**
 * A conclusion for the selected country's line, from the two latest printed values: "United States: private AI investment
 * doubled in 2025", "Japan: rose 1.2 points in 2024". Arithmetic on what the table below prints, nothing else.
 */
function seriesHeadline(name: string, measure: string | null, points: HistoryPoint[], format: NumberFormat): string {
  const [prev, last] = points.slice(-2);
  const a = parseFormatted(formatValue(format, prev.value)), b = parseFormatted(formatValue(format, last.value));
  const subject = measure ? `${name}: ${measure}` : name;
  const since = last.year === prev.year + 1 ? `in ${last.year}` : `from ${prev.year} to ${last.year}`;
  if (a === b) return `${subject} was unchanged ${since}`;
  const level = format.suffix.trim() === "%" || /score|index|rank|rate|growth|change|balance/i.test(format.unit);
  if (level || a <= 0 || b <= 0) {
    const diff = formatValue({ ...format, prefix: format.suffix.trim() === "%" ? "" : format.prefix, suffix: format.suffix.trim() === "%" ? "" : format.suffix }, Math.abs(b - a));
    return `${subject} ${b > a ? "rose" : "fell"} ${diff}${format.suffix.trim() === "%" ? " points" : ""} ${since}`;
  }
  const ratio = b / a;
  if (ratio >= 1.95 && ratio < 2.05) return `${subject} doubled ${since}`;
  if (ratio >= 2.95 && ratio < 3.05) return `${subject} tripled ${since}`;
  if (ratio > 0.49 && ratio <= 0.51) return `${subject} halved ${since}`;
  return `${subject} ${b > a ? "rose" : "fell"} ${Math.round(Math.abs(ratio - 1) * 100)}% ${since}`;
}

/** y of the previous line at x, so new points grow out of the old shape even when the years differ. */
function yAt(line: ChartPoint[], x: number) {
  if (line.length === 0) return 92;
  if (x <= line[0].x) return line[0].y;
  for (let i = 1; i < line.length; i++) {
    if (x <= line[i].x) {
      const a = line[i - 1], b = line[i];
      return a.y + ((x - a.x) / (b.x - a.x || 1)) * (b.y - a.y);
    }
  }
  return line.at(-1)!.y;
}

const TWEEN_MS = 380;

function useTweenedPoints(target: ChartPoint[]) {
  const key = target.map((point) => `${point.year}:${point.x.toFixed(3)}:${point.y.toFixed(3)}`).join("|");
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    const to = targetRef.current;
    const from = shownRef.current;
    const set = (next: ChartPoint[]) => { shownRef.current = next; setShown(next); };
    if (from.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { set(to); return; }
    const start = to.map((point) => ({ ...point, y: yAt(from, point.x) }));
    const t0 = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min((now - t0) / TWEEN_MS, 1);
      const e = 1 - Math.pow(1 - t, 3);
      set(to.map((point, i) => ({ ...point, y: start[i].y + (point.y - start[i].y) * e })));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);

  return shown;
}
