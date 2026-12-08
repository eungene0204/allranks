import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("See the world through its rankings – AllRanks", "World rankings drawn as maps, charts and data stories — GDP, happiness, universities, prices and more, each traced to its original source and reference year.", "/");

import ColumnCards from "@/components/ColumnCards";
import { publishedColumns } from "@/lib/columns";
import { publishedCharts } from "@/lib/charts";
import DailyChartCard from "@/components/DailyChartCard";
import FooterFaq from "@/components/FooterFaq";
import ReadingGuideCards from "@/components/ReadingGuideCards";
import { publishedThemes } from "@/lib/theme-content";
import SearchForm from "@/components/SearchForm";
import GlobeExplorer from "@/components/GlobeExplorer";
import RandomRankingCards from "@/components/RandomRankingCards";
import { allRankings, countrySummaries } from "@/lib/data";
import { isPopularRanking, latestHomeRankings, popularHomeRankings } from "@/lib/home-rankings";
import Link from "next/link";
import { toRankingCard } from "@/lib/ranking-card";

const KEY_RANKING_IDS = ["gdp-nominal", "gdp-per-capita", "happiness", "big-mac", "internet-speed-fixed", "corruption-perceptions"];

export default function HomePage() {
  const countries = countrySummaries();
  const all = allRankings();
  // Country-specific rankings (US states…) live on their country page; the home page shows the world ones.
  const rankings = all.filter((r) => !r.scope);
  const latestRankings = latestHomeRankings(rankings);
  const popularRankings = popularHomeRankings(rankings);
  // The first screen leads with a handful of widely searched rankings; the rest stay in the popular grid below.
  const keyRankings = KEY_RANKING_IDS.map((id) => rankings.find((r) => r.id === id)).filter((r) => r !== undefined).map(toRankingCard);
  const keyIds = new Set(keyRankings.map((r) => r.id));
  return (
    <>
      <section className="hero center home-hero" aria-labelledby="home-headline">
        <h1 id="home-headline">
          See the world <em>through its rankings.</em>
        </h1>
        <p>{all.length.toLocaleString("en-US")} rankings across {countries.length} countries, drawn as maps, charts and stories — each traced to its original source and reference year.</p>
        <SearchForm hero />
      </section>

      <div className="home-explore">
        <section className="home-key-rankings" aria-labelledby="home-key-title">
          <div className="home-key-heading">
            <h2 id="home-key-title">Key rankings</h2>
            <Link href="/popular">All popular →</Link>
          </div>
          <ol className="key-ranking-list">
            {keyRankings.map((r) => {
              const leader = r.top[0];
              return (
                <li key={r.id}>
                  <Link href={`/ranking/${r.id}`}>
                    <span className="key-icon" aria-hidden="true">{r.icon}</span>
                    <span className="key-body">
                      <span className="key-title">{r.title}</span>
                      {leader && <span className="key-leader">#1 {leader.flag} {leader.name} · {leader.formatted}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>

        <GlobeExplorer countries={countries.map(({ appearances, regional: _regional, ...country }) => ({
          ...country,
          appearanceCount: appearances.length,
          // Previews lead with widely known rankings (GDP, happiness…) before niche indicators.
          appearances: [...appearances.filter((a) => isPopularRanking(a.id)), ...appearances.filter((a) => !isPopularRanking(a.id))].slice(0, 6),
        }))} />
      </div>
      <details className="ranking-directory">
        <summary>Browse country rankings by name</summary>
        <ul>{[...countries].sort((a, b) => a.name.localeCompare(b.name, "en")).map(({ code, name }) => (
          <li key={code}><Link href={`/country/${code}`} prefetch={false}>{name}</Link></li>
        ))}</ul>
      </details>

      {(() => { const today = publishedCharts()[0]; return today && <section className="home-daily-chart" aria-labelledby="home-daily-chart-title">
        <div className="reading-guides-heading columns-heading">
          <h2 id="home-daily-chart-title">Daily Chart</h2>
          <Link href="/charts">All daily charts →</Link>
        </div>
        <DailyChartCard chart={today} />
      </section>; })()}

      <section className="home-themes" aria-labelledby="home-themes-title">
        <div className="reading-guides-heading columns-heading">
          <h2 id="home-themes-title">Themes</h2>
          <Link href="/themes">All themes →</Link>
        </div>
        <div className="theme-grid">{publishedThemes().map((t) => <Link key={t.id} className="theme-card" href={`/themes/${t.id}`}>
          <span className="theme-icon" aria-hidden="true">{t.icon}</span>
          <h3>{t.title}</h3>
          <p>{t.dek}</p>
        </Link>)}</div>
      </section>

      <ReadingGuideCards limit={3} />

      <div className="reading-guides-heading columns-heading">
        <h2 className="section">Latest rankings</h2>
        <Link href="/latest">All latest rankings →</Link>
      </div>
      <RandomRankingCards rankings={latestRankings.map(toRankingCard)} shuffle={false} />

      <h2 className="section">Popular rankings</h2>
      <RandomRankingCards rankings={popularRankings.filter((r) => !keyIds.has(r.id)).slice(0, 15).map(toRankingCard)} limit={15} rerollOnRestore className="popular-ranking-cards" />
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
