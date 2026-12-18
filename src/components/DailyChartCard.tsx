import Link from "next/link";
import type { PublishedChart } from "@/lib/charts";
import { columnDateLabel } from "@/lib/columns";

/** One automatically selected Daily Chart: the branded card image plus its data headline and links. */
export default function DailyChartCard({ chart, heading: H = "h3", priority = false }: { chart: PublishedChart; heading?: "h2" | "h3"; priority?: boolean }) {
  const href = `/ranking/${chart.ranking.id}`;
  return <article className="daily-chart">
    <Link href={href} className="daily-chart-image" prefetch={false}>
      {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG route, already sized */}
      <img src={chart.card("square")} width={1080} height={1080} alt={`${chart.ranking.title}: ${chart.headline}`} loading={priority ? "eager" : "lazy"} />
    </Link>
    <div className="daily-chart-text">
      <p className="daily-chart-kicker"><time dateTime={chart.date}>{columnDateLabel(chart.date)}</time> · {chart.pillarName}</p>
      <H><Link href={href} prefetch={false}>{chart.headline}</Link></H>
      <p className="muted">{chart.ranking.title} · {chart.ranking.source.name}</p>
      <p className="daily-chart-downloads">Download: {(["square", "portrait", "story", "wide"] as const).map((f, i) => <span key={f}>{i > 0 && " · "}<a href={`${chart.card(f)}&download=1`} rel="nofollow" download>{f}</a></span>)}</p>
    </div>
  </article>;
}
