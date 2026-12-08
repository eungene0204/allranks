import type { HistoryLine } from "@/lib/history-insights";
import { Label, spread } from "./Annotation";

type Layout = { W: number; H: number; LEFT: number; RIGHT: number; font: number; gap: number; chars: number; className: string };
// Wide fills a desktop column. Compact is drawn narrower with larger type and shorter names, so that scaled to a phone's width
// the labels stay around 12px instead of shrinking to 6px (same approach as the divergence slope chart).
const WIDE: Layout = { W: 680, H: 360, LEFT: 74, RIGHT: 200, font: 12, gap: 17, chars: 22, className: "bump bump-wide" };
const COMPACT: Layout = { W: 360, H: 400, LEFT: 52, RIGHT: 116, font: 13, gap: 17, chars: 12, className: "bump bump-compact" };
const TOP = 16, BOTTOM = 30;

/**
 * Bump chart: the current top 10's positions in every compared year (1 at the top). Lines the story is about take the accent;
 * the rest are grey. Names sit at the line ends (no legend). A year missing a compared country leaves a gap, not an invented point.
 */
/** `tone`: a rise and a drop shown together take two colours (accent up, the chart's negative colour down). `labelled`: every
 *  line any finding names; when the end labels would collide, only these keep a label (the grey rest are named in the table). */
type Props = { years: number[]; lines: HistoryLine[]; count: number; focus: string[]; tone?: Record<string, "up" | "down">; labelled?: string[]; title: string };

export default function Bump(props: Props) {
  const { years, lines, count } = props;
  return <>
    <BumpSvg {...props} L={WIDE} />
    <BumpSvg {...props} L={COMPACT} />
    {/* The wrapper is the 1px clipped box: a table's width can't be forced below its content, so it would widen the page on mobile. */}
    <div className="sr-only"><table>
      <caption>Positions by year, among {count} countries compared</caption>
      <thead><tr><th scope="col">Country</th>{years.map((yr) => <th key={yr} scope="col">{yr}</th>)}</tr></thead>
      <tbody>{lines.map((l) => <tr key={l.code}><th scope="row">{l.name}</th>{l.ranks.map((k, j) => <td key={years[j]}>{k ?? "—"}</td>)}</tr>)}</tbody>
    </table></div>
  </>;
}

function BumpSvg({ years, lines, count, focus, tone = {}, labelled = focus, title, L }: Props & { L: Layout }) {
  const { W, H, LEFT, RIGHT } = L;
  const ranks = lines.flatMap((l) => l.ranks.filter((k): k is number => k !== null));
  const maxRank = Math.max(10, ...ranks);
  // x follows the calendar, so a gap between published years (2014, 2017, 2021) looks like one.
  const span = Math.max(1, years.at(-1)! - years[0]);
  const x = (i: number) => LEFT + ((years[i] - years[0]) / span) * (W - LEFT - RIGHT);
  // Ranks on a log axis: the current top 10 keep most of the height while a climb from #99 still fits (labelled ticks, noted in the caption).
  const y = (k: number) => TOP + (Math.log(k) / Math.log(maxRank)) * (H - TOP - BOTTOM);
  const ticks = [1, 2, 3, 5, 10, 20, 50, 100, 200].filter((k) => k <= maxRank);
  // End labels: every line when they fit; when spreading them would move any off its line, only the named ones.
  const all = spread(lines.map((l) => y(l.last)), L.gap, TOP, H - BOTTOM);
  const crowded = lines.some((l, i) => Math.abs(all[i] - y(l.last)) > 2);
  const named = new Set(labelled);
  const keep = lines.map((l) => !crowded || named.has(l.name));
  const kept = spread(lines.filter((_, i) => keep[i]).map((l) => y(l.last)), L.gap, TOP, H - BOTTOM);
  const ends = lines.map((_, i) => (keep[i] ? kept[keep.slice(0, i).filter(Boolean).length] : 0));
  const starts = spread(lines.map((l) => (l.ranks[0] === null ? -1e6 : y(l.ranks[0]))), 15, -1e6, H - BOTTOM);
  const tickEvery = years.length > (L === WIDE ? 8 : 4) ? (L === WIDE ? 2 : 3) : 1; // label every year, or fewer when crowded
  // Years sit at calendar spacing, so two close years (2016, 2017) can still collide: keep a label only when it clears the last one
  // kept by a four-digit width, and always keep the first and last year.
  const minGap = (L.font - 1) * 2.8;
  const shown = new Set<number>();
  let lastX = -Infinity;
  years.forEach((_, i) => {
    const end = i === years.length - 1;
    if (!end && i % tickEvery !== 0) return;
    if (end && x(i) - lastX < minGap && shown.size > 1) shown.delete([...shown].at(-1)!);
    if (end || x(i) - lastX >= minGap) { shown.add(i); lastX = x(i); }
  });
  const focusSet = new Set(focus);
  const ordered = [...lines].sort((a, b) => Number(focusSet.has(a.name)) - Number(focusSet.has(b.name)));
  return (
    <svg className={L.className} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Positions of ${lines.length} countries (the current top 10 and those named in the findings) in ${title} from ${years[0]} to ${years.at(-1)}, among ${count} countries with data in both end years. Rank axis is logarithmic. Details in the table that follows.`}>
      {ticks.map((k) => <g key={k} className="bump-grid">
        <line x1={LEFT} x2={W - RIGHT} y1={y(k)} y2={y(k)} />
        <Label x={0} y={y(k)} size={L.font - 1}>#{k}</Label>
      </g>)}
      {years.map((yr, i) => shown.has(i) && <Label key={yr} x={x(i)} y={H - 10} anchor="middle" size={L.font - 1}>{yr}</Label>)}
      {ordered.map((l) => {
        const i = lines.indexOf(l);
        const d = l.ranks.map((k, j) => k === null ? "" : `${j === 0 || l.ranks[j - 1] === null ? "M" : "L"}${x(j).toFixed(1)},${y(k).toFixed(1)}`).join("");
        const hl = focusSet.has(l.name);
        return <g key={l.code} data-name={l.name} className={["bump-line", hl && "hl", hl && tone[l.name]].filter(Boolean).join(" ")}>
          <title>{`${l.name}: #${l.ranks[0] ?? "—"} in ${years[0]}, #${l.last} in ${years.at(-1)}`}</title>
          <path d={d} />
          <circle cx={x(years.length - 1)} cy={y(l.last)} r={3.5} />
          {/* Highlight state lives on the group (.bump-line.hl) so scrollytelling can move it; start ranks show only when highlighted. */}
          {l.ranks[0] !== null && <Label x={x(0) - 6} y={starts[i]} anchor="end" size={L.font} className="bump-start">#{l.ranks[0]}</Label>}
          {keep[i] && <Label x={W - RIGHT + 8} y={ends[i]} size={L.font}>{`#${l.last} ${l.name.length > L.chars ? `${l.name.slice(0, L.chars - 1)}…` : l.name}`}</Label>}
        </g>;
      })}
    </svg>
  );
}
