import { formatValue, ranked } from "@/lib/format";
import type { Ranking } from "@/lib/types";
import { rankingEntity } from "@/lib/entity";
import { chartCoverage } from "@/lib/viz";
import { nameInText } from "@/lib/insight-engine";

// Groups of ranks, best first. The top three (the headline's subject) carry the accent; #4–10 are grey and the rest light grey.
const GROUPS: [number, number][] = [[1, 1], [2, 3], [4, 10]];
const SHADES = ["hl", "hl2", "g"];

/** An additive total held by a few entries: 100 squares, one per percent, filled from the top rank down. */
export default function Waffle({ ranking: r, focus }: { ranking: Ranking; focus?: string[] }) {
  const e = ranked(r).filter((x) => x.value > 0);
  if (e.length < 5) return null;
  const total = e.reduce((s, x) => s + x.value, 0);
  const sum = (from: number, to: number) => e.slice(from - 1, to).reduce((s, x) => s + x.value, 0);
  const groups = [
    ...GROUPS.filter(([from]) => from <= e.length).map(([from, to], i) => ({
      shade: SHADES[i],
      label: from === to ? `#${from} ${e[from - 1].name}` : `#${from}–${Math.min(to, e.length)}`,
      names: e.slice(from - 1, to).map((x) => x.name),
      value: sum(from, to),
    })),
  ];
  const restFrom = GROUPS.at(-1)![1] + 1;
  if (e.length >= restFrom) groups.push({ shade: "none", label: `The other ${e.length - restFrom + 1}`, names: [], value: sum(restFrom, e.length) });

  // Largest-remainder rounding so the squares always add up to exactly 100.
  const exact = groups.map((g) => (g.value / total) * 100);
  const cells = exact.map(Math.floor);
  let left = 100 - cells.reduce((s, c) => s + c, 0);
  [...exact.keys()].sort((a, b) => (exact[b] % 1) - (exact[a] % 1)).forEach((i) => { if (left-- > 0) cells[i]++; });
  const squares = groups.flatMap((g, gi) => Array.from({ length: cells[gi] }, () => g.shade));
  const top3 = (sum(1, 3) / total) * 100;
  const leadOnly = focus?.length === 1 && focus[0] === e[0].name;

  return (
    <figure className="viz waffle">
      <div className="wf-head">
        {/* The chart's own title states the headline's fact: #1 alone when the headline is about #1, else the top three.
            "Recorded total": the sum of this list's entries, which need not be a world total. */}
        {leadOnly
          ? <><b>{Math.round((e[0].value / total) * 100)}%</b><span>of the recorded total is held by {nameInText(e[0], r)} alone</span></>
          : <><b>{Math.round(top3)}%</b><span>of the recorded total is held by {nameInText(e[0], r)}, {nameInText(e[1], r)} and {nameInText(e[2], r)}</span></>}
      </div>
      <div className="wf-body">
        <div className="wf-grid" role="img" aria-label={`Waffle chart: ${groups.map((g, i) => `${g.label} ${cells[i]}%`).join(", ")}.`}>
          {squares.map((shade, i) => (
            <i key={i} className={shade} />
          ))}
        </div>
        <ul className="wf-key">
          {groups.map((g, i) => (
            <li key={g.label}>
              <i className={g.shade} />
              <span>
                <b>{g.label}</b>
                {g.names.length > 1 && <span className="muted"> {g.names.join(", ")}</span>}
              </span>
              <span className="wf-pct">{cells[i]}%</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="viz-cap">
        Each square is 1% of the combined total of {formatValue(r, total)}{chartCoverage(r).note ? "" : ` (${e.length} ${rankingEntity(r).many})`}, filled from the top-ranked entry down.{chartCoverage(r).note && ` ${chartCoverage(r).note}`}
      </figcaption>
    </figure>
  );
}
