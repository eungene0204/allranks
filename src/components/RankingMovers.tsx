"use client";

import { useEffect, useRef, useState } from "react";
import { formatValue } from "@/lib/format";
import type { Mover, RankingMovers as MoversResponse } from "@/lib/ranking-history";
import type { Ranking } from "@/lib/types";

type Props = { id: string; format: Pick<Ranking, "prefix" | "suffix" | "decimals" | "unit"> };

function MoverList({ title, rows, format, up }: { title: string; rows: Mover[]; format: Props["format"]; up: boolean }) {
  return <div className="movers-col">
    <h3>{title}</h3>
    {rows.length ? <ol>{rows.map((m) => <li key={m.code}>
      <span className="movers-name">{m.name}</span>
      <span className={up ? "movers-delta up" : "movers-delta down"} aria-label={`${up ? "up" : "down"} ${Math.abs(m.from - m.to)} places`}>
        {up ? "▲" : "▼"} {Math.abs(m.from - m.to)}
      </span>
      <small>#{m.from} → #{m.to} · {formatValue(format, m.fromValue)} → {formatValue(format, m.toValue)}</small>
    </li>)}</ol> : <p className="muted">No country moved in this direction.</p>}
  </div>;
}

/** Climbers and fallers between the stored year and one or five years earlier, from the source's annual series. */
export default function RankingMovers({ id, format }: Props) {
  const [span, setSpan] = useState<1 | 5>(1);
  const [data, setData] = useState<MoversResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "empty">("loading");
  const cache = useRef(new Map<number, MoversResponse | null>());

  useEffect(() => {
    if (cache.current.has(span)) { const hit = cache.current.get(span)!; setData(hit); setStatus(hit ? "ready" : "empty"); return; }
    const controller = new AbortController();
    setStatus("loading");
    fetch(`/api/ranking-movers/${encodeURIComponent(id)}?span=${span}`, { signal: controller.signal })
      .then((res) => res.ok ? res.json() as Promise<MoversResponse> : null)
      .then((json) => { cache.current.set(span, json); setData(json); setStatus(json ? "ready" : "empty"); })
      .catch(() => { if (!controller.signal.aborted) { setData(null); setStatus("empty"); } });
    return () => controller.abort();
  }, [id, span]);

  return <section className="ranking-movers" aria-labelledby="movers-title">
    <div className="ranking-history-heading">
      <div><h2 id="movers-title">Who moved up and down</h2>
        <p>Biggest changes in position, from the source’s own annual series.</p></div>
      <div className="movers-toggle" role="group" aria-label="Compare with">
        {([1, 5] as const).map((s) => <button key={s} type="button" aria-pressed={span === s} onClick={() => setSpan(s)}>vs {s} year{s > 1 ? "s" : ""} earlier</button>)}
      </div>
    </div>
    {status === "loading" && !data && <p className="ranking-history-status" role="status">Loading annual data…</p>}
    {status === "empty" && <p className="ranking-history-status">The source does not have comparable values for both years.</p>}
    {data && status !== "empty" && <div className="movers-body" aria-busy={status === "loading"} data-loading={status === "loading" || undefined}>
      <div className="movers-grid">
        <MoverList title="Climbed most" rows={data.risers} format={format} up />
        <MoverList title="Fell most" rows={data.fallers} format={format} up={false} />
      </div>
      <p className="comparison-note">{data.from} vs {data.to}. Positions are recounted among the {data.count} listed countries that have a value in both years, so entries joining or leaving the source’s coverage do not move anyone. The source may have revised earlier values since this table was saved. A change in position can come from others moving, not only from the country itself. <a href={data.source}>Annual data</a>.</p>
    </div>}
  </section>;
}
