/** Where a name label sits relative to its mark: right, left, above or below. */
export type LabelSide = "r" | "l" | "t" | "b";

/** A mark to label. `x`/`y` are in nominal px of the plot (`bounds`), `r` is the mark's radius in the same px. */
export type LabelMark = { x: number; y: number; r: number; text: string };

type Box = { x0: number; y0: number; x1: number; y1: number };

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 + 2 && b.x0 < a.x1 + 2 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2;

/**
 * Greedy label placement. Marks come in priority order (first = most important, gets the best spot).
 * Each name tries right, left, above, below and takes the side that covers the fewest other names and marks.
 * With `hideCrowded`, a name that still collides with something stays hidden (null) instead of overlapping.
 * Text width is estimated (`charW` px per character) because the browser lays the text out later.
 * `minScale` is the smallest rendered width over `bounds.w` (a 375px phone): the plot shrinks but the text does not, so the
 * off-plot test measures each name at that scale and a name at the right edge goes left instead of past the screen.
 */
export function placeLabels(
  marks: LabelMark[],
  bounds: { w: number; h: number },
  opts: { charW?: number; lineH?: number; hideCrowded?: boolean; minScale?: number; fixed?: (LabelSide | null)[] } = {},
): (LabelSide | null)[] {
  const { charW = 7, lineH = 14, hideCrowded = false, minScale = 1, fixed } = opts;
  const circles: Box[] = marks.map((d) => ({ x0: d.x - d.r, y0: d.y - d.r, x1: d.x + d.r, y1: d.y + d.r }));
  const sidesOf = (d: LabelMark): [LabelSide, Box][] => {
    const w = d.text.length * charW + 6;
    const gap = d.r + 4;
    return [
      ["r", { x0: d.x + gap, y0: d.y - lineH / 2, x1: d.x + gap + w, y1: d.y + lineH / 2 }],
      ["l", { x0: d.x - gap - w, y0: d.y - lineH / 2, x1: d.x - gap, y1: d.y + lineH / 2 }],
      ["t", { x0: d.x - w / 2, y0: d.y - gap - lineH, x1: d.x + w / 2, y1: d.y - gap }],
      ["b", { x0: d.x - w / 2, y0: d.y + gap, x1: d.x + w / 2, y1: d.y + gap + lineH }],
    ];
  };
  // Labels already decided (`fixed`) keep their side and are obstacles for every other name.
  const placed: Box[] = fixed ? marks.flatMap((d, i) => (fixed[i] ? [sidesOf(d).find(([s]) => s === fixed[i])![1]] : [])) : [];
  return marks.map((d, i) => {
    if (fixed?.[i]) return fixed[i];
    const boxes = sidesOf(d);
    const w = d.text.length * charW + 6;
    const others = circles.filter((_, j) => j !== i);
    // Off-plot sides count as collisions, as do other marks and names already placed.
    const grow = w / minScale - w;
    const offPlot = ([side, b]: [LabelSide, Box]) =>
      (side === "l" ? b.x0 - grow : side === "r" ? b.x0 : b.x0 - grow / 2) < 0 ||
      (side === "r" ? b.x1 + grow : side === "l" ? b.x1 : b.x1 + grow / 2) > bounds.w ||
      b.y0 < 0 || b.y1 > bounds.h;
    const cost = (box: [LabelSide, Box]) =>
      (offPlot(box) ? 10 : 0) + // past the screen edge is worse than touching another mark
      others.filter((c) => overlaps(box[1], c)).length +
      placed.filter((q) => overlaps(box[1], q)).length;
    const pick = boxes.reduce((best, cur) => (cost(cur) < cost(best) ? cur : best));
    if (hideCrowded && cost(pick) > 0) return null;
    placed.push(pick[1]);
    return pick[0];
  });
}

/**
 * Labels for a plot that scales down to a phone (`minScale` = phone plot width ÷ `bounds.w`) while its HTML text keeps its size.
 * `wideScale` is the narrowest plot that still shows the wide-only names (plot width at the 640px breakpoint ÷ `bounds.w`).
 * Names that fit at phone scale are placed first and keep that side on every screen; names that only fit on a wide screen come
 * second, around them, with `wide: true` (the caller hides them on narrow screens: `.viz-note.wide-only` in globals.css).
 * `keep` marks are labelled on every screen even where crowded (the headline's subject).
 */
export function placeLabelsResponsive(
  marks: LabelMark[],
  bounds: { w: number; h: number },
  opts: { charW?: number; lineH?: number; minScale: number; wideScale: number; keep?: (i: number) => boolean },
): { side: LabelSide | null; wide: boolean }[] {
  const { charW = 7, lineH = 14, minScale, wideScale, keep = () => false } = opts;
  const narrow = placeLabels(marks, bounds, { charW: charW / minScale, lineH: lineH / minScale, hideCrowded: true });
  const wide = placeLabels(marks, bounds, { charW: charW / wideScale, lineH: lineH / wideScale, hideCrowded: true, fixed: narrow });
  return marks.map((d, i) => {
    if (narrow[i]) return { side: narrow[i], wide: false };
    if (wide[i]) return { side: wide[i], wide: !keep(i) };
    return keep(i) ? { side: d.x > bounds.w * 0.7 ? "l" : "r", wide: false } : { side: null, wide: false };
  });
}
