import Link from "next/link";
import { getCategory } from "@/lib/categories";
import type { PublishedChart } from "@/lib/charts";
import { columnDateLabel } from "@/lib/columns";
import type { RankingCardData } from "@/lib/types";

// The home page's front: a publisher's layout (three columns — latest, today's feature, popular — then a series band and a
// feed with a sidebar). Each item is a ranking's own chart poster with its category, AllRanks' update date, title and the
// conclusion line from the story engine (src/lib/story.ts). Server components; the posters are lazy-loaded PNG routes.

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** A section label on a rule, with an optional "all" link. */
export function FrontLabel({ id, title, href, more = "All" }: { id: string; title: string; href?: string; more?: string }) {
  return (
    <div className="front-label">
      <h2 id={id}>{title}</h2>
      {href && <Link href={href}>{more} →</Link>}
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

/** A list item: small poster on the left, category and title on the right. `wide` gives the poster more room. */
export function FrontRow({ r, wide = false }: { r: RankingCardData; wide?: boolean }) {
  return (
    <li className={wide ? "front-row wide" : "front-row"}>
      <Link href={`/ranking/${r.id}`} prefetch={false}>
        <Poster r={r} />
        <span className="front-row-text">
          <Kicker r={r} />
          <h3>{r.title}</h3>
        </span>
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
        <span key={f}>{i > 0 && " · "}<a href={`${chart.card(f)}&download=1`} download>{f}</a></span>
      ))}</p>
    </article>
  );
}
