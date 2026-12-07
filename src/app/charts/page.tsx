import Link from "next/link";
import DailyChartCard from "@/components/DailyChartCard";
import { publishedCharts } from "@/lib/charts";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(
  "Daily Chart — one ranking, one picture, every day",
  "Every day AllRanks automatically picks one public ranking and turns it into a sourced chart you can read in seconds, download or share.",
  "/charts",
);

export default function ChartsPage() {
  const charts = publishedCharts();
  return <>
    <div className="page-head">
      <h1>Daily Chart</h1>
      <p>One ranking, one picture, every day. Charts are selected and drawn automatically from public, source-checked rankings; every number comes from the linked ranking. <Link href="/charts/feed.xml">RSS feed</Link></p>
    </div>
    {charts.length === 0 ? <p className="muted">The first Daily Chart appears after the next daily update.</p>
      : <div className="daily-chart-list">{charts.map((c, i) => <DailyChartCard key={c.date} chart={c} heading="h2" priority={i === 0} />)}</div>}
  </>;
}
