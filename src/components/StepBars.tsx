import { CLEAR_LEAN } from "@/lib/theme-stories";

/** "k of n" bars against the halfway mark: accented when clearly past it or short of it, grey when about half. */
export default function StepBars({ bars }: { bars: { label: string; k: number; n: number }[] }) {
  return <ul className="theme-step-bars">{bars.map((b) => <li key={b.label}>
    <span>{b.label}</span><b>{b.k} of {b.n}</b>
    <span className={Math.abs(b.k / b.n - 0.5) >= CLEAR_LEAN ? "tsb-track over" : "tsb-track"} aria-hidden="true"><i style={{ width: `${((b.k / b.n) * 100).toFixed(1)}%` }} /></span>
  </li>)}<li className="tsb-key" aria-hidden="true"><span>half</span></li></ul>;
}
