"use client";

import { useSyncExternalStore } from "react";
import type { PinRow } from "@/lib/glance";
import { currentPin, setPin, subscribePin } from "@/lib/pin";

/**
 * "Your country": the reader picks a country once (stored in localStorage, src/lib/pin.ts) and every country ranking then shows
 * its rank, value and distance from the median here, and outlines it in the chart and the table. The outline is a reference mark,
 * not the accent colour, which stays on the entries the headline is about.
 */
export default function PinCountry({ rows, n, noun }: { rows: PinRow[]; n: number; noun: string }) {
  const pin = useSyncExternalStore(subscribePin, currentPin, () => "");
  const row = rows.find((x) => x.code === pin);
  const options = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className={row ? "pin-country pinned" : "pin-country"}>
      {/* The code is checked against /^[A-Z]{2}$/ before it reaches this rule (currentPin). */}
      {row && (
        <style>{`.ranking-hero a[href="/country/${row.code}"]{outline:2px solid var(--text);outline-offset:1px;border-radius:3px}
.ranking-hero a[href="/country/${row.code}"] use{stroke:var(--text);stroke-width:2.5px}
.ranking-tiers circle[data-country="${row.code}"]{stroke:var(--text);stroke-width:2.5px;r:7px}
.divergence-slope [data-country="${row.code}"]{opacity:1;font-weight:700}.divergence-slope g[data-country="${row.code}"] line{stroke-width:3.5px}
.ranking-hero .hb li:has(a[href="/country/${row.code}"]),.ranking-full tr[data-country="${row.code}"],.hero-table tr[data-country="${row.code}"]{outline:2px solid var(--text);outline-offset:-2px;border-radius:4px}`}</style>
      )}
      <label>
        <span className="pin-label">📌 Your country</span>
        <select value={row ? pin : ""} onChange={(e) => setPin(e.target.value)} aria-label="Pin a country to compare">
          <option value="">{pin && !row ? "Not in this list — pick another" : "Pin a country…"}</option>
          {options.map((x) => <option key={x.code} value={x.code}>{x.flag} {x.name}</option>)}
        </select>
      </label>
      {row ? (
        <p className="pin-result">
          <strong>{row.flag} {row.name}</strong> is <strong>#{row.rank}</strong> of {n} {noun} at <strong>{row.value}</strong>, {row.vsMedian}.
          <button type="button" className="pin-clear" onClick={() => setPin("")}>Unpin</button>
        </p>
      ) : (
        <p className="pin-result muted">Pick a country to see where it stands here and on every other country ranking.</p>
      )}
    </div>
  );
}
