import type { StepCompare as Compare } from "@/lib/theme-scrolly";

/** One group of countries on one measure (or two stacked shares), highest first; the ones the step names are accented. */
export default function StepCompare({ data: { label, parts, rows, missing } }: { data: Compare }) {
  return <div className="step-compare">
    <p className="tsc-head">{label}</p>
    {parts && <p className="step-compare-key" aria-hidden="true">{parts.map((p) => <span key={p}>{p}</span>)}</p>}
    <ul>{rows.map((r) => <li key={r.code} className={r.on ? "named" : undefined}>
      <span>{r.flag} {r.name}</span>
      <span className="step-compare-track" aria-hidden="true">{r.widths.map((w, i) => <i key={i} style={{ width: `${w.toFixed(1)}%` }} />)}</span>
      <b>{r.value}</b>
    </li>)}</ul>
    {missing.length > 0 && <p className="step-compare-note">No figure in this source for {missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}` : missing[0]}.</p>}
  </div>;
}
