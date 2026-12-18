import Link from "next/link";
import { getCategory } from "@/lib/categories";
import type { PublishedChart } from "@/lib/charts";
import { columnDateLabel, columnPath, type Column } from "@/lib/columns";
import type { FeaturedStory } from "@/lib/featured-story";
import type { RankingCardData } from "@/lib/types";
import { CardTop3 } from "./RankingCard";
import ShareBar from "./ShareBar";
import type { StoryStrip } from "@/lib/story-strip";

// The home page's front: a publisher's layout (three columns — latest, today's feature, popular — then a series band and a
// feed with a sidebar). Each item is a ranking's own chart poster with its category, AllRanks' update date, title and the
// conclusion line from the story engine (src/lib/story.ts). Server components; the posters are lazy-loaded PNG routes.

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** A section label: an accent tab, a serif title and an optional "all" link. */
export function FrontLabel({ id, title, href, more = "All", note }: { id: string; title: string; href?: string; more?: string; note?: string }) {
  return (
    <div className="front-label">
      <h2 id={id}><span className="front-label-tab" aria-hidden="true" />{title}</h2>
      {href && <Link href={href}>{more} →</Link>}
      {note && <p className="front-label-note">{note}</p>}
    </div>
  );
}

function Kicker({ r }: { r: RankingCardData }) {
  return (
    <p className="front-kicker">
      <span>{getCategory(r.category)?.name ?? r.category}</span>
      <time dateTime={r.updatedAt}>{DATE.format(new Date(r.updatedAt))}</time>
    </p>
  );
}

function Poster({ r, eager = false }: { r: RankingCardData; eager?: boolean }) {
  return (
    <span className="front-img" aria-hidden="true">
      {r.poster
        // eslint-disable-next-line @next/next/no-img-element -- infographic PNG drawn per ranking, CDN-cached
        ? <img src={r.poster} alt="" width={960} height={576} loading={eager ? "eager" : "lazy"} decoding="async" />
        : <span className="front-img-empty">{r.icon}</span>}
    </span>
  );
}

/** The column's first story: full-width poster, then category, title and the conclusion line. */
export function FrontLead({ r }: { r: RankingCardData }) {
  return (
    <article className="front-lead">
      <Link href={`/ranking/${r.id}`} prefetch={false}>
        <Poster r={r} eager />
        <Kicker r={r} />
        <h3>{r.title}</h3>
        {r.headline && <p className="front-dek">{r.headline}</p>}
      </Link>
    </article>
  );
}

/** A list item: category, title, the conclusion line and the top three as bars (the same rows and highlight as the page
 *  chart). A thumbnail poster under ~260px is unreadable, so only `wide` rows keep one; the numbered index leads with its
 *  numeral instead. */
export function FrontRow({ r, wide = false, n }: { r: RankingCardData; wide?: boolean; n?: number }) {
  return (
    <li className={wide ? "front-row wide" : "front-row"}>
      <Link href={`/ranking/${r.id}`} prefetch={false}>
        {n !== undefined && <span className="front-num" aria-hidden="true">{String(n).padStart(2, "0")}</span>}
        {wide && <Poster r={r} />}
        <span className="front-row-text">
          {/* Numbered index: a small poster carries the headline and the top rows, so the text is only kicker and title. */}
          {n !== undefined && <Poster r={r} />}
          <Kicker r={r} />
          <h3>{r.title}</h3>
          {n === undefined && r.headline && <p className="front-dek">{r.headline}</p>}
          {n === undefined && <CardTop3 r={r} mini />}
        </span>
      </Link>
    </li>
  );
}

/** A popular ranking as a tile: its poster with the popularity place stamped on the corner, then kicker and title. */
export function FrontTile({ r, n }: { r: RankingCardData; n: number }) {
  return (
    <li className="front-tile">
      <Link href={`/ranking/${r.id}`} prefetch={false}>
        {/* The same format as the other home lists: the ranking's poster, then kicker and title. */}
        <Poster r={r} />
        <span className="front-tile-meta"><span className="front-stamp" aria-hidden="true">No. {n}</span><Kicker r={r} /></span>
        <h3>{r.title}</h3>
      </Link>
    </li>
  );
}

/** Today's chart as the page's main story: the wide data card, the date and theme, and the finding as a large headline. */
export function FrontFeature({ chart }: { chart: PublishedChart }) {
  const href = `/ranking/${chart.ranking.id}`;
  return (
    <article className="front-feature">
      <Link href={href} prefetch={false}>
        <span className="front-img wide">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG route, already sized */}
          <img src={chart.card("wide")} alt={`${chart.ranking.title}: ${chart.headline}`} width={1200} height={630} loading="eager" />
        </span>
        <p className="front-kicker"><span>Today’s chart · {chart.pillarName}</span><time dateTime={chart.date}>{columnDateLabel(chart.date)}</time></p>
        <h3>{chart.headline}</h3>
        <p className="front-dek">{chart.ranking.title} · {chart.ranking.source.name}</p>
      </Link>
      <p className="front-downloads">Download the chart: {(["square", "portrait", "story", "wide"] as const).map((f, i) => (
        <span key={f}>{i > 0 && " · "}<a href={`${chart.card(f)}&download=1`} rel="nofollow" download>{f}</a></span>
      ))}</p>
    </article>
  );
}

/**
 * The featured story (src/lib/featured-story.ts). Profile: the theme's short question, then two countries' positions in a
 * few of its tables — each a track from #1 to the last, the dot at the country's place, with the figure behind it — then what the two
 * countries' figures say in one sentence (its cells marked) and the next question, linked to the table that answers it. Share: the ranking's leader against everyone else as one bar, with the
 * denominator spelled out (the listed rows, not the source's wider total).
 */
export function FrontFeaturedStory({ story: s }: { story: FeaturedStory }) {
  const more = <p className="featured-more"><Link href={`/themes/${s.theme.id}`}>Explore the story: {s.chapters} rankings in “{s.theme.title}” →</Link></p>;
  if (s.kind === "profile") {
    const p = s.profile;
    const marked = new Set(p.marks.map(([c, id]) => `${c}|${id}`));
    return (
      <section className="featured-story" aria-labelledby="featured-story-title">
        <p className="featured-kicker">Featured story · {s.theme.title}</p>
        <h2 id="featured-story-title"><Link href={`/themes/${s.theme.id}`}>{s.question}</Link></h2>
        <div className="fp-grid">
          {p.countries.map((c) => (
            <div key={c.code} className="fp-country">
              <p className="fp-name"><Link href={`/country/${c.code}`}>{c.flag} {c.name}</Link></p>
              <ul>
                {p.cols.map((col, i) => {
                  const k = c.ranks[i];
                  const hit = marked.has(`${c.code}|${col.id}`);
                  return (
                    <li key={col.id} className={hit ? "fp-row hit" : "fp-row"}>
                      <Link href={`/ranking/${col.id}`} prefetch={false} className="fp-label">{col.label}{col.hint && <small>{col.hint}</small>}</Link>
                      <span className="fp-track" aria-hidden="true">{k !== undefined && <i style={{ left: `${(((k - 1) / Math.max(col.n - 1, 1)) * 100).toFixed(1)}%` }} />}</span>
                      <span className="fp-rank">{k === undefined ? "not listed" : <>{c.values[i]}<small>#{k} / {col.n}</small></>}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <p className="featured-reading">{p.reading ?? p.surprise}</p>
        {p.next && <p className="featured-turn"><Link href={`/ranking/${p.next.id}`} prefetch={false}>{p.next.question} →</Link></p>}
        <p className="fp-axis">Each line runs from #1 (left) to the last listed country (right). #1 is the highest figure, not a grade. Tables: {p.cols.map((c) => `${c.label} ${c.period}`).join(" · ")}.</p>
        {more}
      </section>
    );
  }
  const pct = Math.round(s.share * 100);
  return (
    <section className="featured-story" aria-labelledby="featured-story-title">
      <p className="featured-kicker">Featured story · {s.theme.title}</p>
      <h2 id="featured-story-title"><Link href={`/ranking/${s.ranking.id}`} prefetch={false}>{s.ranking.title}: how much does #1 hold?</Link></h2>
      <ShareBar lead={`${s.leader.flag} ${s.leader.name}`.trim()} share={s.share} />
      <p className="featured-text">{pct}% of the total across the {s.listed} entries listed in this ranking ({s.ranking.asOf ?? s.ranking.year}). The source’s own total can cover more; the share here uses the listed rows. <Link href={`/ranking/${s.ranking.id}`} prefetch={false}>{s.ranking.title} →</Link></p>
      {s.turn && <p className="featured-turn">{s.turn}</p>}
      {more}
    </section>
  );
}

/** "Visual essays & columns": the newest columns as cards, each with the poster of the ranking it analyses. */
export function FrontColumns({ columns }: { columns: { column: Column; poster?: string; category?: string }[] }) {
  return (
    <ol className="front-columns">{columns.map(({ column: c, poster, category }) => <li key={c.id}>
      <Link href={columnPath(c.id)}>
        {poster && <span className="front-img" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- infographic PNG drawn per ranking, CDN-cached */}
          <img src={poster} alt="" width={960} height={576} loading="lazy" decoding="async" />
        </span>}
        <p className="front-kicker">{category && <span>{category}</span>}<time dateTime={c.publishedOn}>{columnDateLabel(c.publishedOn)}</time></p>
        <h3>{c.title}</h3>
        <p className="front-dek">{c.summary}</p>
      </Link>
    </li>)}</ol>
  );
}

/**
 * The story strip (src/lib/story-strip.ts): two countries followed across three rankings. One track per ranking, #1 on the
 * left, every listed country a grey tick; the first country in the accent (label above its dot), the second in ink (label
 * below), so one country's profile reads straight down the tracks.
 */
export function FrontStoryStrip({ strip }: { strip: StoryStrip }) {
  const [a, b] = strip.countries;
  return (
    <section className="story-strip" aria-labelledby="story-strip-title">
      <p className="featured-kicker">{strip.kicker} · two countries, three measures</p>
      <h2 id="story-strip-title">{strip.headline}.</h2>
      <p className="story-strip-key"><span className="ss-key a">{a.flag} {a.name}</span><span className="ss-key b">{b.flag} {b.name}</span><span className="muted">Each line is one ranking, #1 on the left and the last on the right; grey ticks are the other listed countries.</span></p>
      <ol className="ss-tracks">
        {strip.tracks.map((t) => (
          <li key={t.ranking.id}>
            <Link className="ss-label" href={`/ranking/${t.ranking.id}`} prefetch={false}>
              <b>{t.label[0].toUpperCase() + t.label.slice(1)}</b>
              <span>#1 = {t.top} · {t.count} countries · {t.ranking.asOf ?? t.ranking.year}</span>
            </Link>
            <span className="ss-track" role="img" aria-label={`${t.label}: ${a.name} #${t.marks[0].rank} (${t.marks[0].value}), ${b.name} #${t.marks[1].rank} (${t.marks[1].value}) of ${t.count}`}>
              {t.ticks.map((x, i) => <i key={i} className="ss-tick" style={{ left: `${(x * 100).toFixed(2)}%` }} />)}
              {t.marks.map((m, i) => (
                <span key={i} className={i === 0 ? "ss-mark a" : "ss-mark b"} style={{ left: `${(m.at * 100).toFixed(2)}%` }} data-edge={m.at > 0.8 ? "end" : m.at < 0.2 ? "start" : undefined}>
                  <span className="ss-mark-label">#{m.rank} · {m.value}</span>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ol>
      <p className="story-strip-more"><Link href={`/themes/${strip.theme.id}`}>Read the series: {strip.theme.title} →</Link></p>
    </section>
  );
}
