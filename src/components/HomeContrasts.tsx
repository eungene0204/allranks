import Link from "next/link";
import { Fragment } from "react";
import type { Contrast, LeaderSplit } from "@/lib/home-contrasts";
import type { RankingCardData } from "@/lib/types";
import { CardTop3 } from "./RankingCard";

// The home page's contrasts (src/lib/home-contrasts.ts): the hook that opens the page and the interludes that break the
// card lists. Each is drawn differently from a ranking card on purpose, so the eye stops: a slope chart, a question that
// opens to its answer, two lists side by side under "vs". Server components; the question uses <details>, no script.

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * Slope chart: the shared countries' positions on two lists (left = the list the country leads, right = the other), every
 * country a faint grey line, the named one in the accent with its two positions labelled. #1 at the top of both axes.
 */
export function ContrastSlope({ c, size = "lg" }: { c: Contrast; size?: "lg" | "sm" }) {
  const W = 320, H = size === "lg" ? 220 : 170, X0 = 70, X1 = 250, T = 14, B = H - 14;
  const y = (rank: number) => T + ((rank - 1) / Math.max(c.n - 1, 1)) * (B - T);
  return (
    <figure className={`contrast-slope ${size}`}>
      <figcaption className="contrast-slope-axes"><span>{cap(c.labelA)}</span><span>{cap(c.labelB)}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${c.country.name}: #${c.ra} of ${c.n} for ${c.labelA}, #${c.rb} of ${c.n} for ${c.labelB}. Grey lines are the other ${c.n - 1} countries.`}>
        <line className="cs-axis" x1={X0} x2={X0} y1={T} y2={B} />
        <line className="cs-axis" x1={X1} x2={X1} y1={T} y2={B} />
        {c.points.map(([a, b], i) => <line key={i} className="cs-ctx" x1={X0} x2={X1} y1={y(a)} y2={y(b)} />)}
        <line className="cs-focus" x1={X0} x2={X1} y1={y(c.ra)} y2={y(c.rb)} />
        <circle className="cs-dot" cx={X0} cy={y(c.ra)} r={4.5} />
        <circle className="cs-dot" cx={X1} cy={y(c.rb)} r={4.5} />
        <text className="cs-label" x={X0 - 9} y={y(c.ra) + 4} textAnchor="end">#{c.ra}</text>
        <text className="cs-label" x={X1 + 9} y={y(c.rb) + 4}>#{c.rb}</text>
        <text className="cs-end" x={X0 - 9} y={B + 4} textAnchor="end">#{c.n}</text>
        <text className="cs-end" x={X1 + 9} y={B + 4}>#{c.n}</text>
      </svg>
    </figure>
  );
}

const periodNote = (c: Contrast) => c.periods ? `${c.a.title} ${c.periods[0]}, ${c.b.title} ${c.periods[1]}` : `${c.a.asOf ?? c.a.year}`;

/** The page's first story: one country near the top of one list and far down the other, as a sentence and a slope chart. */
export function HomeHook({ c }: { c: Contrast }) {
  return (
    <section className="home-hook" aria-labelledby="home-hook-title">
      <div className="home-hook-text">
        <p className="eyebrow">Today’s contrast</p>
        <h2 id="home-hook-title">{c.country.flag} {c.country.name} is <em>#{c.ra}</em> for {c.labelA} — and <em>#{c.rb}</em> for {c.labelB}.</h2>
        <p className="home-hook-dek">
          {c.pair.question}. {cap(c.labelA)}: {c.va}; {c.labelB}: {c.vb}. Ranked among the same {c.n} countries, highest value = #1 ({periodNote(c)}).
        </p>
        <p className="home-hook-links">
          <Link className="btn btn-primary btn-sm" href={`/ranking/${c.a.id}`}>{c.a.title} →</Link>
          <Link className="btn btn-sm" href={`/ranking/${c.b.id}`}>{c.b.title} →</Link>
          <Link className="home-hook-country" href={`/country/${c.country.code}`}>Every ranking for {c.country.name}</Link>
        </p>
      </div>
      <ContrastSlope c={c} />
    </section>
  );
}

/** A question between the card lists: the first position is given, the reader guesses the second, the answer opens. */
export function ContrastQuestion({ c }: { c: Contrast }) {
  return (
    <aside className="interlude interlude-question" aria-label="Question">
      <p className="eyebrow">Guess first</p>
      <details>
        <summary>
          <span className="iq-q">{c.country.flag} {c.country.name} is #{c.ra} of {c.n} for {c.labelA}. Where do you think it ranks for {c.labelB}?</span>
          <span className="iq-reveal btn btn-sm">Show the answer</span>
        </summary>
        <div className="iq-answer">
          <p className="iq-a"><strong>#{c.rb} of {c.n}</strong> {cap(c.labelB)}: {c.vb}; {c.labelA}: {c.va}. {cap(c.pair.question)}, ranked among the same {c.n} countries.</p>
          <ContrastSlope c={c} size="sm" />
          <p className="iq-links"><Link href={`/ranking/${c.a.id}`}>{c.a.title}</Link> · <Link href={`/ranking/${c.b.id}`}>{c.b.title}</Link> · <Link href={`/country/${c.country.code}`}>{c.country.name}</Link></p>
        </div>
      </details>
    </aside>
  );
}

/** Two lists of the same countries with different #1s, side by side under one sentence. */
export function LeaderSplitInterlude({ s, cardA, cardB }: { s: LeaderSplit; cardA: RankingCardData; cardB: RankingCardData }) {
  return (
    <aside className="interlude interlude-split" aria-label="Two rankings compared">
      <p className="eyebrow">Same countries, two different #1s</p>
      <h2 className="is-title">{s.leaderA.flag} {s.leaderA.name} leads {s.labelA}; {s.leaderB.flag} {s.leaderB.name} leads {s.labelB}.</h2>
      <p className="is-dek">Among the {s.n} countries in both lists, {s.leaderA.name} is #{s.leaderAOnB} for {s.labelB} and {s.leaderB.name} is #{s.leaderBOnA} for {s.labelA}.</p>
      <div className="is-pair">
        {[cardA, cardB].map((r, i) => (
          <Fragment key={r.id}>
            {i === 1 && <span className="is-vs" aria-hidden="true">vs</span>}
            <Link className="is-side" href={`/ranking/${r.id}`} prefetch={false}>
              <span className="is-name">{r.title}</span>
              <CardTop3 r={r} mini />
            </Link>
          </Fragment>
        ))}
      </div>
    </aside>
  );
}
