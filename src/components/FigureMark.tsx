import type { Insight } from "@/lib/insight-engine";

/** A finding's key number with a short label saying what it measures ("3.9×" over "#1 vs. #2"): a bare "3.9×" reads as nothing. */
export function FigureMark({ figure, className }: { figure: NonNullable<Insight["figure"]>; className: string }) {
  return <span className={`figure-mark ${className}`}>
    <strong>{figure.value}</strong>
    <small>{figure.label}</small>
  </span>;
}
