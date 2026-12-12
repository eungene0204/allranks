import Link from "next/link";
import type { ScrollStoryData, StoryRow } from "@/lib/scroll-story";
import HistoryScrolly from "./HistoryScrolly";

// Scroll stories (src/lib/scroll-story.ts, FR-175): a sticky chart of rank strips — every country a grey tick at its
// position (#1 at the left), the named countries as dots — beside steps that each bring in one row or one country.
// HistoryScrolly toggles .hl on the [data-name] groups; CSS hides what a step has not reached (only with script and motion).
// Used by the home page (the Big Mac story) and by every ranking page whose data carry a story.

const W = 560, ROW = 100, TOP = 8, X0 = 16, X1 = W - 16;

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
      {marks.map((m, k) => {
        const cx = x(m.rank), right = cx > W * 0.6;
        // The reader's country is labelled under the axis, so it never sits on the lead's label (#3 and #32 are close); so is
        // a second named country within a fifth of the strip of the first (#1 and #2 side by side).
        const crowded = k > 0 && Math.abs(cx - x(marks[0].rank)) < (X1 - X0) / 5;
        const ly = m.code === below || crowded ? axis + 28 : axis - 14;
        return (
          <g key={m.code} data-name={`${row.key}-${m.code}`} className="ps-mark">
            <circle cx={cx} cy={axis} r={6} />
            <text x={cx + (right ? -10 : 10)} y={ly} textAnchor={right ? "end" : "start"}>{m.flag} #{m.rank} · {m.value}</text>
          </g>
        );
      })}
    </g>
  );
}

/** The first link is the main button. */
export type StoryLink = { href: string; label: string };

export default function ScrollStory({ story, id, links }: { story: ScrollStoryData; id: string; links: StoryLink[] }) {
  const { rows, reader } = story;
  const below = reader?.code;
  const steps = story.steps.map((s, i) => i < story.steps.length - 1 ? s : {
    ...s,
    ask: reader ? "Check it for yourself:" : "What about other countries?",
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
