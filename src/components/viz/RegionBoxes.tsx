import { countryInfo } from "@/lib/data";
import { quantile } from "@/lib/insight-engine";
import { formatValue } from "@/lib/format";
import { skewScale } from "@/lib/scale";
import { headlineValue } from "@/lib/story";
import type { RankedEntry, Ranking } from "@/lib/types";
import { Label } from "./Annotation";

type Layout = { W: number; LEFT: number; RIGHT: number; ROW: number; font: number; className: string };
// Two drawings, switched by CSS at 640px, so SVG labels stay ~12px on a phone (see Bump.tsx).
const WIDE: Layout = { W: 680, LEFT: 96, RIGHT: 88, ROW: 34, font: 12, className: "boxes-wide" };
const COMPACT: Layout = { W: 380, LEFT: 92, RIGHT: 72, ROW: 40, font: 13, className: "boxes-compact" };
const TOP = 12, AXIS = 26;
const REGIONS = ["Africa", "Americas", "Asia", "Europe", "Oceania"];

export type RegionBox = { region: string; n: number; min: number; q1: number; median: number; q3: number; max: number };

/** Five-number summary per world region with at least five entries, ordered by median (table order). */
export function regionBoxes(r: Ranking, rows: RankedEntry[]): RegionBox[] {
  const boxes = REGIONS.flatMap((region) => {
    const vs = rows.filter((x) => countryInfo(x.country)?.region === region).map((x) => x.value).sort((a, b) => a - b);
    return vs.length >= 5 ? [{ region, n: vs.length, min: vs[0], q1: quantile(vs, 0.25), median: quantile(vs, 0.5), q3: quantile(vs, 0.75), max: vs.at(-1)! }] : [];
  });
  return boxes.sort((a, b) => (r.order === "asc" ? a.median - b.median : b.median - a.median));
}

/**
 * Box plot by world region (requirement 3: group distribution and spread). Box = middle half, bar = median, whiskers = lowest to
 * highest. The region holding the #1 entry takes the accent; medians are labelled directly.
 */
export default function RegionBoxes({ ranking: r, rows }: { ranking: Ranking; rows: RankedEntry[] }) {
  const boxes = regionBoxes(r, rows);
  if (boxes.length < 3) return null;
  const leadRegion = countryInfo(rows[0].country)?.region;
  return <figure className="region-boxes">
    <BoxesSvg r={r} boxes={boxes} rows={rows} lead={leadRegion} L={WIDE} />
    <BoxesSvg r={r} boxes={boxes} rows={rows} lead={leadRegion} L={COMPACT} />
    <figcaption>Box: middle half of each region’s entries · bar: median (labelled) · line: lowest to highest{logAxis(rows) ? " · logarithmic axis (zeros sit at the left edge)" : ""}. Regions with fewer than five entries are left out{leadRegion ? `; ${leadRegion === "Americas" ? "the Americas" : leadRegion}, home of #1, is highlighted` : ""}.</figcaption>
  </figure>;
}

// One axis for all regions, logarithmic when the largest value is more than 50× the median (src/lib/scale.ts skewScale).
const axis = (rows: RankedEntry[]) => skewScale(rows.map((x) => x.value));
const logAxis = (rows: RankedEntry[]) => axis(rows).log;

function BoxesSvg({ r, boxes, rows, lead: leadRegion, L }: { r: Ranking; boxes: RegionBox[]; rows: RankedEntry[]; lead?: string; L: Layout }) {
  // Ticks in the ranking's own number format at one significant digit ("$10M", "$1B"), so 0.01 on a USD-billion axis reads as $10M.
  const tick = (t: number) => (t === 0 ? "0" : formatValue({ ...r, digits: 1 }, t));
  const { W, LEFT, RIGHT, ROW } = L;
  const scale = axis(rows);
  const x = (v: number) => LEFT + Math.max(0, Math.min(1, scale.pos(v))) * (W - LEFT - RIGHT);
  const H = TOP + boxes.length * ROW + AXIS;
  return (
    <svg className={L.className} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Distribution by world region${scale.log ? " on a logarithmic axis" : ""}: ${boxes.map((b) => `${b.region} median ${headlineValue(r, b.median)} (${b.n} entries)`).join("; ")}.`}>
      {scale.ticks.map((t) => <g key={t} className="bump-grid"><line x1={x(t)} x2={x(t)} y1={TOP} y2={H - AXIS} /><Label x={x(t)} y={H - 10} anchor="middle" size={L.font - 1}>{tick(t)}</Label></g>)}
      {boxes.map((b, i) => {
        const cy = TOP + i * ROW + ROW / 2, hl = b.region === leadRegion;
        return <g key={b.region} className={hl ? "box hl" : "box"}>
          <Label x={LEFT - 10} y={cy} anchor="end" size={L.font} hl={hl}>{b.region} <tspan className="viz-sub">{b.n}</tspan></Label>
          <line className="box-whisker" x1={x(b.min)} x2={x(b.max)} y1={cy} y2={cy} />
          <rect x={x(b.q1)} y={cy - 9} width={Math.max(2, x(b.q3) - x(b.q1))} height={18} rx={3} />
          <line className="box-median" x1={x(b.median)} x2={x(b.median)} y1={cy - 11} y2={cy + 11} />
          {/* The median's value sits on its own mark (above the median bar), not at the end of the whisker. */}
          <Label x={Math.min(W - 4, Math.max(LEFT + 4, x(b.median)))} y={cy - 16} anchor={x(b.median) > W - RIGHT - 20 ? "end" : x(b.median) < LEFT + 20 ? "start" : "middle"} size={L.font - 1} hl={hl}>{headlineValue(r, b.median)}</Label>
        </g>;
      })}
    </svg>
  );
}
