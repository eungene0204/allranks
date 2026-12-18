"use client";

import { useEffect, useState } from "react";
import { useNearViewport } from "./useNearViewport";
import { formatValue, type NumberFormat } from "@/lib/format";
import type { Mover, RankingMovers as MoversResponse } from "@/lib/ranking-history";
import type { Ranking } from "@/lib/types";
import type { Direction } from "@/lib/semantics";
import { moverLabels } from "@/lib/mover-labels";

type Props = {
  id: string; format: NumberFormat;
  /** The table's sort order and, when the classifier is confident, whether #1 is the good or the bad end (src/lib/semantics.ts). */
  order?: Ranking["order"]; direction?: Direction;
};

function MoverList({ title, rows, format, up, good }: { title: string; rows: Mover[]; format: Props["format"]; up: boolean; good?: boolean }) {
  return <div className="movers-col" data-tone={good === undefined ? undefined : good ? "good" : "bad"}>
    <h3>{title}</h3>
    {rows.length ? <ol>{rows.map((m) => <li key={m.code}>
      <span className="movers-name">{m.name}</span>
      <span className={up ? "movers-delta up" : "movers-delta down"} aria-label={`${up ? "up" : "down"} the list ${Math.abs(m.from - m.to)} places`}>
        {up ? "▲" : "▼"} {Math.abs(m.from - m.to)}
      </span>
      <small>#{m.from} → #{m.to} · {formatValue(format, m.fromValue)} → {formatValue(format, m.toValue)}</small>
    </li>)}</ol> : <p className="muted">No country moved in this direction.</p>}
  </div>;
}

const SPANS = [1, 5] as const;
type Span = (typeof SPANS)[number];

/**
 * Climbers and fallers between the stored year and about one or five years earlier, from the source's annual series.
 * Both comparisons load together; a comparison the source cannot support loses its button, and when neither has data the
 * section renders nothing (an empty section with an apology tells the reader nothing).
 */
export default function RankingMovers({ id, format, order, direction }: Props) {
  const {ref, ready} = useNearViewport();
  const labels = moverLabels({ order, direction });
  const [results, setResults] = useState<Partial<Record<Span, MoversResponse | null>>>({});
  const [chosen, setChosen] = useState<Span | null>(null);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setResults({});
    setChosen(null);
    for (const s of SPANS) {
      fetch(`/api/ranking-movers/${encodeURIComponent(id)}?span=${s}`, { signal: controller.signal })
        .then((res) => res.ok ? res.json() as Promise<MoversResponse> : null)
        .catch(() => null)
        .then((json) => { if (!controller.signal.aborted) setResults((prev) => ({ ...prev, [s]: json })); });
    }
    return () => controller.abort();
  }, [id, ready]);

  const available = SPANS.filter((s) => results[s]);
  const settled = SPANS.every((s) => s in results);
  if (settled && !available.length) return null;
  // Default to the 1-year view once it is known; fall back to whichever comparison exists.
  const span = chosen && results[chosen] ? chosen : (results[1] ? 1 : settled || 1 in results ? available[0] : undefined);
  const data = span ? results[span]! : null;
  const label = (m: MoversResponse) => `vs ${m.to - m.from} year${m.to - m.from > 1 ? "s" : ""} earlier (${m.from})`;

  return <section ref={ref} className="ranking-movers" aria-labelledby="movers-title">
    <div className="ranking-history-heading">
      <div><h2 id="movers-title">Who moved up and down</h2>
        <p>Biggest changes in position, from the source’s own annual series.</p>
        <p className="movers-key">{labels.key}</p></div>
      {available.length > 1 && <div className="movers-toggle" role="group" aria-label="Compare with">
        {available.map((s) => <button key={s} type="button" aria-pressed={span === s} onClick={() => setChosen(s)}>{label(results[s]!)}</button>)}
      </div>}
    </div>
    {!data && <p className="ranking-history-status" role="status">{ready ? "Loading annual data…" : "Annual data loads when this chart is in view."}</p>}
    {data && <div className="movers-body">
      <div className="movers-grid">
        {/* The improving column comes first when the direction is known; otherwise up, then down. */}
        {labels.upGood === false ? <>
          <MoverList title={labels.down} rows={data.fallers} format={format} up={false} good />
          <MoverList title={labels.up} rows={data.risers} format={format} up good={false} />
        </> : <>
          <MoverList title={labels.up} rows={data.risers} format={format} up good={labels.upGood} />
          <MoverList title={labels.down} rows={data.fallers} format={format} up={false} good={labels.upGood === undefined ? undefined : false} />
        </>}
      </div>
      <p className="comparison-note">{data.from} vs {data.to}. Positions are recounted among the {data.count} listed countries that have a value in both years, so entries joining or leaving the source’s coverage do not move anyone. The source may have revised earlier values since this table was saved. A change in position can come from others moving, not only from the country itself. <a href={data.source}>Annual data</a>.</p>
    </div>}
  </section>;
}
