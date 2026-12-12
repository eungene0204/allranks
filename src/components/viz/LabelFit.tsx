"use client";
import { useLayoutEffect, useRef } from "react";

const SIDES = ["r", "l", "t", "b"] as const;
type Box = { x0: number; y0: number; x1: number; y1: number };
const hit = (a: Box, b: Box) => a.x0 < b.x1 + 2 && b.x0 < a.x1 + 2 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2;

/**
 * Measured label fit for HTML direct labels on a plot (.viz-note inside a relative container), after the browser lays the text
 * out. src/lib/labels.ts places labels on the server from estimated widths; on a real screen a name can still run past the
 * plot's edge or onto another name. Labels are taken in DOM order (= priority: the story's subject first, then by rank). Each
 * keeps its planned side if that box is inside the plot and clear of labels already kept; otherwise it tries the other sides;
 * a label that fits nowhere is hidden — unless it is highlighted (.hl), which takes its least-bad side and is never hidden.
 * Hidden names stay reachable: every country is a link with its value in the tooltip and the table below.
 * Re-runs when the plot resizes (rotation, zoom).
 */
export default function LabelFit({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => {
      const notes = [...el.querySelectorAll<HTMLElement>(".viz-note")];
      // Reset to the server's plan before measuring.
      for (const n of notes) {
        if (!n.dataset.side) n.dataset.side = SIDES.find((s) => n.classList.contains(s)) ?? "r";
        n.classList.remove(...SIDES, "fit-hidden");
        n.style.marginLeft = "";
        n.style.marginTop = "";
        n.classList.add(n.dataset.side);
      }
      const plot = el.getBoundingClientRect();
      if (!plot.width) return;
      const kept: Box[] = [];
      for (const n of notes) {
        if (getComputedStyle(n).display === "none") continue;
        const hl = n.classList.contains("hl");
        const planned = n.dataset.side as (typeof SIDES)[number];
        const order = [planned, ...SIDES.filter((s) => s !== planned)];
        let best: { side: string; cost: number; box: Box; dx: number; dy: number } | undefined;
        // Highlighted names may also step one or two lines up or down when every side is taken (two subjects side by side).
        const h = n.offsetHeight + 2;
        const shifts = hl ? [0, h, -h, 2 * h, -2 * h] : [0];
        search: for (const dy of shifts) for (const side of order) {
          n.classList.remove(...SIDES);
          n.classList.add(side);
          const r = n.getBoundingClientRect();
          const box = { x0: r.left - plot.left, y0: r.top - plot.top + dy, x1: r.right - plot.left, y1: r.bottom - plot.top + dy };
          // A highlighted name may slide sideways back inside the plot (it is never hidden), so score it after the slide.
          const dx = hl ? (box.x0 < 0 ? -box.x0 : box.x1 > plot.width ? plot.width - box.x1 : 0) : 0;
          box.x0 += dx; box.x1 += dx;
          const out = Math.max(0, -box.x0) + Math.max(0, box.x1 - plot.width) + Math.max(0, -box.y0) + Math.max(0, box.y1 - plot.height);
          const cost = (out > 0 ? 1000 + out : 0) + kept.filter((k) => hit(box, k)).length * 100 + Math.abs(dx) / 1000 + Math.abs(dy) / 500;
          if (!best || cost < best.cost) best = { side, cost, box, dx, dy };
          if (cost < 1) break search;
        }
        n.classList.remove(...SIDES);
        n.classList.add(best!.side);
        if (best!.cost >= 1 && !hl) { n.classList.add("fit-hidden"); continue; }
        if (best!.dx) n.style.marginLeft = `${best!.dx}px`;
        if (best!.dy) n.style.marginTop = `${best!.dy}px`;
        kept.push(best!.box);
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={root} {...rest}>{children}</div>;
}
