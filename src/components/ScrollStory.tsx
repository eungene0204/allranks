import Link from "next/link";
import type { ScrollStoryData, StoryRow, StoryStep } from "@/lib/scroll-story";
import HistoryScrolly from "./HistoryScrolly";
import StepBars from "./StepBars";
import ThemeReaderStep from "./ThemeReaderStep";

// Scroll stories (src/lib/scroll-story.ts, FR-175): a sticky chart of rank strips — every country a grey tick at its
// position (#1 at the left), the named countries as dots — beside steps that each bring in one row or one country.
// HistoryScrolly toggles .hl on the [data-name] groups; CSS hides what a step has not reached (only with script and motion).
// Used by the home page (the Big Mac story) and by every ranking page whose data carry a story.

const W = 560, ROW = 100, TOP = 8, X0 = 16, X1 = W - 16;

/**
 * Where each dot's label goes so that none overlap when all are shown (the closing steps, and every step without motion):
 * beside its dot above the axis, else below it, else below and past the label in the way. Widths are for the phone's larger text.
 */
function labelSpots(marks: { x: number; chars: number; below: boolean }[], last: number) {
  const taken = { above: [] as [number, number][], below: [[X0, X0 + 18], [last - 50, last]] as [number, number][] };
  return marks.map((m) => {
    const w = 30 + m.chars * 11.5, end = m.x > W * 0.6;
    const from = end ? m.x - 10 - w : m.x + 10;
    const free = (lane: [number, number][], a: number) => !lane.some(([s, e]) => a < e && a + w > s);
    const lane = !m.below && free(taken.above, from) ? "above" : "below";
    let at = from;
    if (!free(taken[lane], at)) {
      const stops = taken[lane].map(([s, e]) => (end ? s - w - 8 : e + 8)).filter((a) => a >= X0 && a + w <= W && free(taken[lane], a));
      if (stops.length) at = stops.reduce((p, q) => (Math.abs(q - from) < Math.abs(p - from) ? q : p));
    }
    taken[lane].push([at, at + w]);
    return { x: end ? at + w : at, below: lane === "below", end };
  });
}

function Strip({ row, i, below }: { row: StoryRow; i: number; below?: string }) {
  const y0 = TOP + i * ROW, axis = y0 + 52;
  const x = (rank: number) => X0 + ((rank - 1) / Math.max(row.n - 1, 1)) * (X1 - X0);
  const marks = Object.values(row.marks);
  return (
    <g data-name={`row-${row.key}`} className="ps-row">
      <text className="ps-title" x={X0} y={y0 + 14}>{row.label} <tspan className="ps-period">· {row.period}</tspan></text>
      {row.note && <text data-name="note" className="ps-note" x={X1} y={y0 + 14} textAnchor="end">{row.note}</text>}
      <line className="ps-axis" x1={X0} x2={X1} y1={axis} y2={axis} />
      {row.ranks.map((r, k) => <line key={k} className="ps-tick" x1={x(r)} x2={x(r)} y1={axis - 7} y2={axis + 7} />)}
      <text className="ps-end" x={X0} y={axis + 22}>#1</text>
      <text className="ps-end" x={X1} y={axis + 22} textAnchor="end">#{row.n}</text>
      {labelSpots(marks.map((m) => ({ x: x(m.rank), chars: `#${m.rank} · ${m.value}`.length, below: m.code === below })), x(row.n)).map((at, k) => {
        const m = marks[k];
        return (
          <g key={m.code} data-name={`${row.key}-${m.code}`} className="ps-mark">
            <circle cx={x(m.rank)} cy={axis} r={6} />
            <text x={at.x} y={at.below ? axis + 28 : axis - 14} textAnchor={at.end ? "end" : "start"}>{m.flag} #{m.rank} · {m.value}</text>
          </g>
        );
      })}
    </g>
  );
}

/** The first link is the main button. */
export type StoryLink = { href: string; label: string };

export default function ScrollStory({ story, id, storyId, links }: { story: ScrollStoryData; id: string; storyId?: string; links: StoryLink[] }) {
  const { rows, reader } = story;
  const below = reader?.code;
  const figure = (s: StoryStep) => s.yours && story.tables ? <ThemeReaderStep id={storyId ?? id} tables={story.tables} /> : s.bars ? <>
    <StepBars bars={s.bars} />
    <p className="theme-reader-key">Each bar: of the countries in the upper half here, how many are also in the upper half of that list. With no link, about half would be. It does not say why.</p>
  </> : null;
  const steps = story.steps.map((s, i) => i < story.steps.length - 1 ? { ...s, body: figure(s) } : {
    ...s,
    body: figure(s),
    ask: reader || story.tables ? "Check it for yourself:" : "What about other countries?",
    extra: <p className="ps-links">{links.map((l, k) => l.href.startsWith("#")
      ? <a key={l.href} className={k === 0 ? "btn btn-primary btn-sm" : "btn btn-sm"} href={l.href}>{l.label}</a>
      : <Link key={l.href} className={k === 0 ? "btn btn-primary btn-sm" : "btn btn-sm"} href={l.href}>{l.label}</Link>)}</p>,
  });
  const names = [...new Set(rows.flatMap((r) => Object.values(r.marks).map((m) => m.name)))];
  return (
    <section className="price-story" aria-labelledby={id}>
      <p className="eyebrow">One discovery per scroll</p>
      <h2 id={id}>{story.title}</h2>
      <HistoryScrolly className="price-story-scrolly" steps={steps}>
        <figure className="ps-figure">
          <svg viewBox={`0 0 ${W} ${TOP + rows.length * ROW}`} role="img"
            aria-label={`Positions of ${names.join(", ")} in ${rows.length} rankings: ${rows.map((r) => `${r.label}, ${Object.values(r.marks).map((m) => `${m.name} #${m.rank} of ${r.n}`).join(", ")}`).join("; ")}.`}>
            {rows.map((row, i) => <Strip key={row.key} row={row} i={i} below={below} />)}
          </svg>
          <figcaption>Each tick is a country, placed by its rank: #1 at the left.</figcaption>
        </figure>
      </HistoryScrolly>
      <p className="ps-sources">Rankings and years: {rows.map((r, i) => <span key={r.id}>{i > 0 && " · "}<Link href={`/ranking/${r.id}`}>{r.title}</Link> ({r.period})</span>)}. Ranks are positions in each full list; tied values share a rank.</p>
    </section>
  );
}
