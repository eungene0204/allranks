import Link from "next/link";
import type { FlipRow, PerPersonStory as Story } from "@/lib/per-person-story";
import HistoryScrolly, { type ScrollyStep } from "./HistoryScrolly";
import ThemeReaderStep from "./ThemeReaderStep";

// The main story of a ranking that turns over once population is counted (src/lib/per-person-story.ts, FR-183): a slope chart
// with one line per country, revealed a side at a time by the steps (HistoryScrolly toggles .hl on the [data-name] groups;
// CSS hides what a step has not reached, only with script and motion).

/** ROW: the most a place takes; a long list is packed closer so the drawing is never taller than H and stays on screen. */
type Layout = { W: number; LEFT: number; RIGHT: number; ROW: number; H: number; TOP: number; chars: number; wide: boolean };
// Compact is drawn at phone size, so its labels stay ~13px there instead of shrinking with the desktop drawing.
const WIDE: Layout = { W: 600, LEFT: 205, RIGHT: 385, ROW: 15, H: 480, TOP: 44, chars: 24, wide: true };
const COMPACT: Layout = { W: 340, LEFT: 124, RIGHT: 216, ROW: 10, H: 320, TOP: 40, chars: 14, wide: false };
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function Slope({ story, layout: L, className }: { story: Story; layout: Layout; className: string }) {
  const { rows, leader, winner } = story;
  const row = Math.min(L.ROW, L.H / (rows.length - 1));
  const y = (place: number) => L.TOP + (place - 1) * row;
  const named = [leader, winner];
  const rest = rows.filter((x) => !named.includes(x));
  const tone = (x: FlipRow) => (x === winner ? "flip-mark flip-winner" : "flip-mark");
  const Label = ({ x, side }: { x: FlipRow; side: "total" | "per" }) => {
    const left = side === "total";
    return <text x={left ? L.LEFT - 10 : L.RIGHT + 10} y={y(x[side]) + 5} textAnchor={left ? "end" : "start"}>
      #{x[side]} {clip(x.name, L.chars)}{L.wide && <tspan className="flip-value"> {left ? x.totalValue : x.perValue}</tspan>}
    </text>;
  };
  return <svg className={className} viewBox={`0 0 ${L.W} ${y(rows.length) + 12}`} role="img"
    aria-label={`Slope chart of ${rows.length} countries. ${named.map((x) => `${x.name}: #${x.total} by number, #${x.per} relative to population`).join(". ")}.`}>
    <g data-name="total">
      <text className="flip-head" x={L.LEFT + 4} y={14} textAnchor="end">By number</text>
      <line className="flip-axis" x1={L.LEFT} x2={L.LEFT} y1={y(1)} y2={y(rows.length)} />
      {rest.map((x) => <circle key={x.code} className="flip-dot" cx={L.LEFT} cy={y(x.total)} r={2.5} />)}
    </g>
    <g data-name="per">
      <text className="flip-head" x={L.RIGHT - 4} y={14}>For its population</text>
      <line className="flip-axis" x1={L.RIGHT} x2={L.RIGHT} y1={y(1)} y2={y(rows.length)} />
      {rest.map((x) => <g key={x.code}>
        {L.wide && <title>{`${x.name}: #${x.total} by number (${x.totalValue}), #${x.per} for its population (${x.perValue})`}</title>}
        <line className="flip-line" x1={L.LEFT} y1={y(x.total)} x2={L.RIGHT} y2={y(x.per)} />
        <circle className="flip-dot" cx={L.RIGHT} cy={y(x.per)} r={2.5} />
      </g>)}
    </g>
    {named.map((x) => <g key={x.code} className={tone(x)}>
      <g data-name={`total-${x.code}`}><circle cx={L.LEFT} cy={y(x.total)} r={5} /><Label x={x} side="total" /></g>
      <g data-name={`per-${x.code}`}>
        <line x1={L.LEFT} y1={y(x.total)} x2={L.RIGHT} y2={y(x.per)} />
        <circle cx={L.RIGHT} cy={y(x.per)} r={5} /><Label x={x} side="per" />
      </g>
    </g>)}
  </svg>;
}

export default function PerPersonStory({ story, id, storyId }: { story: Story; id: string; storyId: string }) {
  const { leader, winner, steps: s } = story;
  const opening = ["total", `total-${leader.code}`];
  const both = [...opening, "per", `per-${leader.code}`, `total-${winner.code}`, `per-${winner.code}`];
  const steps: ScrollyStep[] = [
    { text: s.opening, focus: opening, figure: { value: "#1", caption: leader.name, label: leader.name } },
    { text: s.question, focus: [...opening, "per"], body: <p className="flip-text">{s.method}</p> },
    { text: s.both, focus: both, body: <table className="flip-table">
      <thead><tr><th scope="col">Country</th><th scope="col">By number</th><th scope="col">For its population</th></tr></thead>
      <tbody>{[winner, leader].map((x) => <tr key={x.code} className={x === winner ? "flip-winner" : undefined}>
        <th scope="row"><span aria-hidden="true">{x.flag} </span>{x.name}</th><td>#{x.total}</td><td>#{x.per}</td>
      </tr>)}</tbody>
    </table> },
    { text: s.result, focus: both, body: <p className="flip-text">{s.floor}</p>, ask: "Where does your country land?" },
    { text: "Pick a country to see both of its places", focus: both, body: <ThemeReaderStep id={storyId} tables={story.tables} />,
      extra: <p className="ps-links">
        <a className="btn btn-primary btn-sm" href="#explore">See the full table</a>
        <Link className="btn btn-sm" href={`/country/${winner.code}`}>{winner.name}</Link>
      </p> },
  ];
  return <section className="price-story" aria-labelledby={id}>
    <p className="eyebrow">One discovery per scroll</p>
    <h2 id={id}>{story.title}</h2>
    <HistoryScrolly className="price-story-scrolly" steps={steps}>
      <figure className="ps-figure flip-figure">
        <Slope story={story} layout={WIDE} className="flip-wide" />
        <Slope story={story} layout={COMPACT} className="flip-compact" />
        <figcaption>Each line is a country; #1 is at the top.</figcaption>
      </figure>
    </HistoryScrolly>
    <p className="ps-sources">{story.sample} {story.note} AllRanks calculation from {story.sources.map((x, i) => <span key={x.id}>{i > 0 && " ÷ "}<Link href={`/ranking/${x.id}`}>{x.title}</Link> ({x.period})</span>)}.</p>
  </section>;
}
