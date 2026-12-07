import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("World rankings – AllRanks", "Compare countries across universities, GDP, prices and more. Explore rankings with original sources and reference years.", "/");

import ColumnCards from "@/components/ColumnCards";
import { publishedColumns } from "@/lib/columns";
import { publishedCharts } from "@/lib/charts";
import DailyChartCard from "@/components/DailyChartCard";
import FooterFaq from "@/components/FooterFaq";
import ReadingGuideCards from "@/components/ReadingGuideCards";
import SearchForm from "@/components/SearchForm";
import GlobeExplorer from "@/components/GlobeExplorer";
import RandomRankingCards from "@/components/RandomRankingCards";
import { allRankings, countrySummaries } from "@/lib/data";
import { latestHomeRankings, popularHomeRankings } from "@/lib/home-rankings";
import Link from "next/link";
import { toRankingCard } from "@/lib/ranking-card";

export default function HomePage() {
  const countries = countrySummaries();
  const all = allRankings();
  // Country-specific rankings (US states…) live on their country page; the home page shows the world ones.
  const rankings = all.filter((r) => !r.scope);
  const latestRankings = latestHomeRankings(rankings);
  const popularRankings = popularHomeRankings(rankings);
  return (
    <>
      <section className="hero center home-hero" aria-labelledby="home-headline">
        <div className="hero-data-label">
          <span><b>{all.length.toLocaleString("en-US")}</b> total rankings</span>
          <span className="hero-data-divider" aria-hidden="true" />
          <span><b>{countries.length}</b> countries</span>
        </div>
        <h1 id="home-headline">
          <span className="hero-headline-line">World rankings.</span>{" "}
          <em>Compare countries<span className="hero-period">.</span></em>
        </h1>
        <p>Compare countries using rankings with original sources and reference years.<br className="hero-copy-break" /> Discover where each country stands.</p>
        <div className="hero-explore-cue" aria-hidden="true">
          <span>One world. A thousand perspectives.</span>
          <span className="hero-cue-line" />
        </div>
      </section>

      <GlobeExplorer countries={countries.map(({ appearances, regional, ...country }) => ({
        ...country,
        appearanceCount: appearances.length,
        appearances: appearances.slice(0, 6),
        leadCount: appearances.filter((a) => a.rank === 1).length,
        leads: appearances.filter((a) => a.rank === 1).slice(0, 3).map(({ id, title, icon, logo }) => ({ id, title, icon, logo })),
        regionalCount: regional.length,
        regionalIcons: regional.slice(0, 8).map((r) => r.icon),
      }))} />
      <details className="ranking-directory">
        <summary>Browse country rankings by name</summary>
        <ul>{[...countries].sort((a, b) => a.name.localeCompare(b.name, "en")).map(({ code, name }) => (
          <li key={code}><Link href={`/country/${code}`} prefetch={false}>{name}</Link></li>
        ))}</ul>
      </details>

      <SearchForm />

      {(() => { const today = publishedCharts()[0]; return today && <section className="home-daily-chart" aria-labelledby="home-daily-chart-title">
        <div className="reading-guides-heading columns-heading">
          <h2 id="home-daily-chart-title">Daily Chart</h2>
          <Link href="/charts">All daily charts →</Link>
        </div>
        <DailyChartCard chart={today} />
      </section>; })()}

      <ReadingGuideCards limit={3} />

      <div className="reading-guides-heading columns-heading">
        <h2 className="section">Latest rankings</h2>
        <Link href="/latest">All latest rankings →</Link>
      </div>
      <RandomRankingCards rankings={latestRankings.map(toRankingCard)} shuffle={false} />

      <h2 className="section">Popular rankings</h2>
      <RandomRankingCards rankings={popularRankings.slice(0, 15).map(toRankingCard)} limit={15} rerollOnRestore className="popular-ranking-cards" />
      <div className="more-rankings">
        <Link className="more-rankings-link" href="/popular">All popular rankings</Link>
      </div>
      <section className="reading-guides" aria-labelledby="home-columns-title">
        <div className="reading-guides-heading columns-heading">
          <h2 id="home-columns-title">Columns</h2>
          <Link href="/columns">All columns →</Link>
        </div>
        <ColumnCards columns={publishedColumns().slice(0, 2)} heading="h3" />
      </section>
      <FooterFaq />
    </>
  );
}
