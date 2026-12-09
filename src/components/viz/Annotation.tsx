import type React from "react";
import type { ReactNode } from "react";

// Shared direct-label vocabulary for SVG charts (requirement 7): names and values sit next to the marks they describe, with a halo
// in the surface colour so they stay legible over lines and dots. `hl` uses the annotation ink (--chart-annotation), the rest muted.
// Styles: .viz-label / .viz-callout in globals.css (design tokens --chart-*).

type Anchor = "start" | "middle" | "end";

/** A text label at (x, y). */
export function Label({ x, y, anchor = "start", hl = false, size, className, children }: { x: number; y: number; anchor?: Anchor; hl?: boolean; size?: number; className?: string; children: ReactNode }) {
  return <text x={x} y={y} textAnchor={anchor} dominantBaseline="middle" fontSize={size} className={["viz-label", hl && "hl", className].filter(Boolean).join(" ")}>{children}</text>;
}

/** A label joined to its point by a short leader line, for annotations placed away from a crowded mark. */
export function Callout({ from, to, anchor = "start", hl = true, children }: { from: [number, number]; to: [number, number]; anchor?: Anchor; hl?: boolean; children: ReactNode }) {
  return <g className={hl ? "viz-callout hl" : "viz-callout"}>
    <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
    <Label x={to[0] + (anchor === "start" ? 4 : anchor === "end" ? -4 : 0)} y={to[1]} anchor={anchor} hl={hl}>{children}</Label>
  </g>;
}

/** Spread label positions apart so none sit closer than `gap`, keeping their order (used for end-of-line labels). */
export function spread(ys: number[], gap: number, min: number, max: number): number[] {
  const order = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(ys.length);
  let last = -Infinity;
  for (const [y, i] of order) { out[i] = Math.max(y, last + gap, min); last = out[i]; }
  // If the stack ran past the bottom, push it back up.
  const over = Math.max(...out) - max;
  if (over > 0) {
    let next = Infinity;
    for (const [, i] of [...order].reverse()) { out[i] = Math.min(out[i] - over, next - gap); next = out[i]; }
  }
  return out;
}

// ── HTML direct labels ───────────────────────────────────────────────────────────────────────────────────────────────────────
// Hero charts draw text in HTML (it stays legible when the chart scales down on a phone). `NoteLabel` sits beside its mark on the
// given side; render it inside the mark element itself (bubbles, scatter dots) or inside a zero-size `NoteAnchor` at a point
// (map label positions, strip dots). `gap` is the distance from the anchor's edge. Styles: .viz-note in globals.css.

export type NoteSide = "r" | "l" | "t" | "b";

/** `wideOnly`: the label fits only on a wide screen (src/lib/labels.ts placeLabelsResponsive) and is hidden on a phone. */
export function NoteLabel({ side, hl = false, name, value, gap, wideOnly = false }: { side: NoteSide; hl?: boolean; name: ReactNode; value?: string; gap?: number; wideOnly?: boolean }) {
  return <span className={`viz-note ${side}${hl ? " hl" : ""}${wideOnly ? " wide-only" : ""}`} style={gap === undefined ? undefined : ({ "--note-gap": `${gap}px` } as React.CSSProperties)}>
    {hl ? <b>{name}</b> : name}{value && <> {value}</>}
  </span>;
}

export function NoteAnchor({ left, top, children }: { left: string; top: string; children: ReactNode }) {
  return <span className="viz-note-anchor" style={{ left, top }} aria-hidden="true">{children}</span>;
}
