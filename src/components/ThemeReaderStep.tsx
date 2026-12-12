"use client";
import { useSyncExternalStore } from "react";
import type { ReaderTables } from "@/lib/theme-stories";
import { currentPin, setPin, subscribePin } from "@/lib/pin";
import { track } from "@/lib/track";

/** Shown until the reader picks a country (the same stand-in as the question trail, FR-177). */
export const DEFAULT_READER = "KR";

/** The story step about the reader's own country: the pinned one (src/lib/pin.ts), changeable here, in each of the tables. */
export default function ThemeReaderStep({ id, tables: { cols, rows } }: { id: string; tables: ReaderTables }) {
  const pin = useSyncExternalStore(subscribePin, currentPin, () => "");
  const row = rows.find((r) => r.code === pin) ?? rows.find((r) => r.code === DEFAULT_READER) ?? rows[0];
  if (!row) return null;
  return <div className="theme-reader">
    <label>
      <span>Your country</span>
      <select value={row.code} onChange={(e) => { setPin(e.target.value); track("country_pin", { story_id: id, country: e.target.value }); }}>
        {rows.map((r) => <option key={r.code} value={r.code}>{r.flag} {r.name}</option>)}
      </select>
    </label>
    <ul aria-live="polite" aria-label={`${row.name} in each table`}>
      {cols.map((c, i) => {
        const cell = row.cells[i];
        return <li key={c.id}>
          <span className="tsc-label">{c.label}</span>
          <span className="theme-reader-value">{cell?.value ?? "—"}</span>
          <span className="tsc-track" aria-hidden="true">{cell && <i style={{ left: `${(((cell.rank - 1) / Math.max(c.n - 1, 1)) * 100).toFixed(1)}%` }} />}</span>
          <span className={cell && cell.rank <= 10 ? "tsc-rank top" : "tsc-rank"}>{cell ? <>#{cell.rank}<small> / {c.n}</small></> : "not listed"}</span>
        </li>;
      })}
    </ul>
    <p className="theme-reader-key">Left end of each line = #1, the highest figure.</p>
  </div>;
}
