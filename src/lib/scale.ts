/** A 0–1 position scale for a number line, linear or logarithmic, plus tick values that suit it. */
export type Scale = { pos: (v: number) => number; ticks: number[]; log: boolean };

const niceStep = (raw: number) => {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};

function logScale(min: number, max: number): Scale {
  const [a, b] = [Math.log10(min), Math.log10(max)];
  const ticks: number[] = [];
  for (let k = Math.ceil(a); k <= Math.floor(b); k++) ticks.push(10 ** k);
  if (ticks.length < 3) for (let k = Math.floor(a); k <= Math.ceil(b); k++) for (const m of [2, 5]) if (m * 10 ** k >= min && m * 10 ** k <= max) ticks.push(m * 10 ** k);
  return { pos: (v) => (Math.log10(v) - a) / (b - a || 1), ticks: ticks.sort((p, q) => p - q), log: true };
}

export function makeScale(min: number, max: number): Scale {
  if (min > 0 && max / min >= 100) return logScale(min, max);
  const span = max - min || 1;
  const step = niceStep(span / 5);
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + step * 1e-9; t += step) ticks.push(+t.toPrecision(12));
  return { pos: (v) => (v - min) / span, ticks, log: false };
}

/** Share of the axis kept for the "0" slot when a log axis also has to show zeros. */
const ZERO_SLOT = 0.07;

/**
 * A number line for possibly skewed values (requirement P2-1): when the largest value is more than 50× the median, one entry
 * would squash every other mark against zero on a linear axis, so the axis turns logarithmic. Zeros and negatives, which a log
 * axis cannot place, share a "0" slot at the left edge. Otherwise the plain makeScale.
 */
export function skewScale(values: number[]): Scale {
  const vs = values.filter(Number.isFinite).sort((p, q) => p - q);
  if (!vs.length) return makeScale(0, 1);
  const min = vs[0], max = vs.at(-1)!;
  const positive = vs.filter((v) => v > 0);
  const median = vs[vs.length >> 1];
  const typical = median > 0 ? median : positive[positive.length >> 1];
  if (!(max > 0 && typical > 0 && max > 50 * typical) || positive.length < 2) return makeScale(min, max);
  const L = logScale(positive[0], max);
  if (min > 0) return L;
  return { pos: (v) => (v <= 0 ? 0 : ZERO_SLOT + (1 - ZERO_SLOT) * L.pos(v)), ticks: [0, ...L.ticks], log: true };
}

/** Compact tick label: 1.2k, 3M… (axis ticks are never in the ranking's own unit, which would be too long). */
export const compact = (v: number) =>
  Math.abs(v) >= 1e6 ? `${+(v / 1e6).toPrecision(3)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toPrecision(3)}k` : v.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** The unit goes on the last tick only, and only when short ("%", "USD"); a long unit ("intl. USD per person") stays in the caption,
 *  so tick labels do not repeat it and collide on narrow screens (data-ink: never repeat the axis unit on every tick). */
export const tickUnit = (unit: string, i: number, count: number) => (i === count - 1 && unit.length <= 6 ? (unit === "%" ? "%" : ` ${unit}`) : "");
