import Link from "next/link";
import { countryInText } from "@/lib/insight-engine";
import type { FlipBar, LeaderFlip } from "@/lib/theme-story";
import type { Ranking } from "@/lib/types";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const period = (r: Ranking) => String(r.asOf ?? r.year);

/** Two bars on one scale: the first country in one colour, the second in the other, in the same order in both charts. */
function Bars({ bars, label }: { bars: [FlipBar, FlipBar]; label: string }) {
  const max = Math.max(...bars.map((b) => b.value));
  return <div className="flip-bars" role="img" aria-label={`${label}: ${bars.map((b) => `${b.side.name} ${b.formatted}`).join(", ")}`}>
    {bars.map((b, i) => <div key={b.side.code} className="flip-row">
      <span className="flip-name">{b.side.flag} {b.side.name}</span>
      <span className="flip-track"><span className={`flip-bar flip-bar-${i ? "y" : "x"}`} style={{ width: `${Math.max(1, (b.value / max) * 100)}%` }} /></span>
      <span className="flip-value">{b.formatted}</span>
    </div>)}
  </div>;
}

/**
 * The theme's cross-ranking story (src/lib/theme-story.ts): two rivals who swap first place between two tables of the theme.
 * Count first, then the question, then the measure that flips the order, and the multiple as the conclusion.
 */
export default function ThemeLeaderFlip({ flip: f }: { flip: LeaderFlip }) {
  const sameSource = f.a.source.name === f.b.source.name;
  const note = (r: Ranking) => `${r.unit} · ${period(r)}${sameSource ? "" : ` · ${r.source.name}`}`;
  return <section className="theme-flip" id="flip" aria-labelledby="theme-flip-title">
    <p className="flip-eyebrow">One story across two chapters</p>
    <h2 id="theme-flip-title">Two measures, two leaders</h2>
    <p className="flip-kicker">{cap(countryInText(f.x.name))} vs. {countryInText(f.y.name)}</p>
    <h3><Link href={`/ranking/${f.a.id}`}>{cap(f.measureA)}</Link></h3>
    <Bars bars={f.barsA} label={cap(f.measureA)} />
    <p className="flip-caption">{note(f.a)}</p>
    <p className="flip-question">{f.question}</p>
    <h3><Link href={`/ranking/${f.b.id}`}>{cap(f.measureB)}</Link></h3>
    <Bars bars={f.barsB} label={cap(f.measureB)} />
    <p className="flip-caption">{note(f.b)}{sameSource ? ` · Both from ${f.a.source.name}` : ""}</p>
    <div className="flip-conclusion">
      <strong className="flip-figure">{f.figure}</strong>
      <p>{f.conclusion}</p>
    </div>
  </section>;
}
