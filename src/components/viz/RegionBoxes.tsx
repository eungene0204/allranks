import { countryInfo } from "@/lib/data";
import { quantile } from "@/lib/insight-engine";
import { compact, makeScale } from "@/lib/scale";
import { headlineValue } from "@/lib/story";
import type { RankedEntry, Ranking } from "@/lib/types";
import { Label } from "./Annotation";

type Layout = { W: number; LEFT: number; RIGHT: number; ROW: number; font: number; className: string };
// Two drawings, switched by CSS at 640px, so SVG labels stay ~12px on a phone (see Bump.tsx).
const WIDE: Layout = { W: 680, LEFT: 96, RIGHT: 88, ROW: 34, font: 12, className: "boxes-wide" };
const COMPACT: Layout = { W: 380, LEFT: 92, RIGHT: 72, ROW: 40, font: 13, className: "boxes-compact" };
const TOP = 8, AXIS = 26;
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
    <BoxesSvg r={r} boxes={boxes} lead={leadRegion} L={WIDE} />
    <BoxesSvg r={r} boxes={boxes} lead={leadRegion} L={COMPACT} />
    <figcaption>Box: middle half of each region’s entries · bar: median (labelled) · line: lowest to highest{logAxis(boxes) ? " · logarithmic axis" : ""}. Regions with fewer than five entries are left out{leadRegion ? `; ${leadRegion === "Americas" ? "the Americas" : leadRegion}, home of #1, is highlighted` : ""}.</figcaption>
  </figure>;
}

const logAxis = (boxes: RegionBox[]) => makeScale(Math.min(...boxes.map((b) => b.min)), Math.max(...boxes.map((b) => b.max))).log;

function BoxesSvg({ r, boxes, lead: leadRegion, L }: { r: Ranking; boxes: RegionBox[]; lead?: string; L: Layout }) {
  const { W, LEFT, RIGHT, ROW } = L;
  const all = boxes.flatMap((b) => [b.min, b.max]);
  const scale = makeScale(Math.min(...all), Math.max(...all));
  const x = (v: number) => LEFT + Math.max(0, Math.min(1, scale.pos(v))) * (W - LEFT - RIGHT);
  const H = TOP + boxes.length * ROW + AXIS;
  return (
    <svg className={L.className} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Distribution by world region${scale.log ? " on a logarithmic axis" : ""}: ${boxes.map((b) => `${b.region} median ${headlineValue(r, b.median)} (${b.n} entries)`).join("; ")}.`}>
      {scale.ticks.map((t) => <g key={t} className="bump-grid"><line x1={x(t)} x2={x(t)} y1={TOP} y2={H - AXIS} /><Label x={x(t)} y={H - 10} anchor="middle" size={L.font - 1}>{compact(t)}</Label></g>)}
      {boxes.map((b, i) => {
        const cy = TOP + i * ROW + ROW / 2, hl = b.region === leadRegion;
        return <g key={b.region} className={hl ? "box hl" : "box"}>
          <Label x={LEFT - 10} y={cy} anchor="end" size={L.font} hl={hl}>{b.region} <tspan className="viz-sub">{b.n}</tspan></Label>
          <line className="box-whisker" x1={x(b.min)} x2={x(b.max)} y1={cy} y2={cy} />
          <rect x={x(b.q1)} y={cy - 9} width={Math.max(2, x(b.q3) - x(b.q1))} height={18} rx={3} />
          <line className="box-median" x1={x(b.median)} x2={x(b.median)} y1={cy - 11} y2={cy + 11} />
          <Label x={x(b.max) + 8} y={cy} size={L.font} hl={hl}>{headlineValue(r, b.median)}</Label>
        </g>;
      })}
    </svg>
  );
}
