"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { currentPin, subscribePin } from "@/lib/pin";
import { formatValue, ranked } from "@/lib/format";
import type { Ranking } from "@/lib/types";
import Mark from "./Mark";
import RankBadge from "./RankBadge";

const LOG_BAR_FLOOR = 10_000_000;
const INITIAL_ROWS = 20;

/** `noun`: what the rows are, plural (src/lib/entity.ts), passed from the server so the client bundle skips the country list. */
export default function RankingTable({ ranking: r, noun = "entries" }: { ranking: Ranking; noun?: string }) {
  const [filter, setFilter] = useState("");
  const [reversed, setReversed] = useState(false);
  const [byName, setByName] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const all = useMemo(() => ranked(r), [r]);
  // The reader's pinned country (PinCountry) stays visible, outlined, even while the table is collapsed to its first rows.
  const pin = useSyncExternalStore(subscribePin, currentPin, () => "");
  const max = Math.max(...all.map((x) => x.value));

  const positionOnly = r.unit === "rank position";
  const q = filter.trim().toLowerCase();
  let rows = all.filter((x) => x.name.toLowerCase().includes(q) || (positionOnly && x.detail?.toLowerCase().includes(q)));
  if (byName) rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  if (reversed) rows = [...rows].reverse();
  // Filtering always shows every match; otherwise only the first rows until "More…" is pressed.
  // Hidden rows stay in the HTML (hidden attribute) so crawlers still see the full list.
  const collapsed = !expanded && !q && rows.length > INITIAL_ROWS;

  return (
    <section className="ranking-full" aria-labelledby="full-ranking-title">
      <h2 id="full-ranking-title">Full ranking · {all.length} {all.length === 1 ? "entry" : noun}</h2>
      <div className="toolbar">
        <input
          type="search"
          placeholder={positionOnly ? "Filter by song or artist…" : "Filter by name…"}
          aria-label="Filter entries"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button type="button" aria-pressed={byName} onClick={() => setByName((v) => !v)}>
          {byName ? "Sort by rank" : "Sort A–Z"}
        </button>
        <button type="button" onClick={() => setReversed((v) => !v)}>
          ⇅ Reverse order
        </button>
      </div>
      {r.id === "us-highest-paid-ceos" && (
        <p className="bar-scale-note">Bar lengths use a logarithmic scale from $10 million, so smaller awards remain visible.</p>
      )}
      <table className="table ranking-data-table">
        <caption className="sr-only">{r.title} — {r.asOf ?? r.year}. Values in {r.unit}.</caption>
        <thead className="sr-only"><tr><th scope="col">Rank</th><th scope="col">Entry</th>{!positionOnly && <th scope="col">Relative value</th>}<th scope="col">Value ({r.unit})</th></tr></thead>
        <tbody>
        {rows.length === 0 && <tr><td colSpan={positionOnly ? 3 : 4} className="empty">No entries match “{filter}”.</td></tr>}
        {rows.map((x, i) => {
          // Rank-style rankings (lower is better) show a bar that grows toward #1.
          const pct = r.unit === "Rank"
            ? ((all.length + 1 - x.rank) / all.length) * 100
            : r.id === "us-highest-paid-ceos"
              ? ((Math.log10(Math.max(x.value, LOG_BAR_FLOOR)) - Math.log10(LOG_BAR_FLOOR)) /
                  (Math.log10(max) - Math.log10(LOG_BAR_FLOOR))) * 100
              : (x.value / max) * 100;
          return (
            <tr className={positionOnly ? "row row-position-only" : "row"} key={x.name} hidden={collapsed && i >= INITIAL_ROWS && !(pin && x.country === pin)} data-country={x.country || undefined}>
              <td><RankBadge rank={x.rank} /></td>
              <th scope="row" className="name">
                {x.logo ? <Mark icon="" logo={x.logo} /> : ((!r.scope && !r.entityType) || r.entityType === "bank") && <span>{x.flag}</span>}
                <span className="name-block">
                  <span className="name-text" title={x.name}>
                    {x.name}
                  </span>
                  {x.detail && <span className="muted row-detail" title={x.detail}>{x.detail}</span>}
                </span>
                {x.logo && ((!r.scope && !r.entityType) || r.entityType === "bank") && <span className="muted">{x.flag}</span>}
              </th>
              {!positionOnly && <td className="track" aria-label="Relative value">
                <div className="fill" style={{ width: `${pct.toFixed(1)}%` }} />
              </td>}
              <td className="val">{formatValue(r, x.value)}</td>
            </tr>
          );
        })}
        </tbody>
      </table>
      {!q && rows.length > INITIAL_ROWS && (
        <div className="table-more">
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Show less" : `More… (${rows.length - INITIAL_ROWS} more)`}
          </button>
        </div>
      )}
      {q && <p className="muted" role="status">{rows.length} of {all.length} entries match.</p>}
    </section>
  );
}
