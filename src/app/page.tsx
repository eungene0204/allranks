import { HOME_TITLE } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(HOME_TITLE, "World rankings drawn as maps, charts and data stories — GDP, happiness, universities, prices and more, each traced to its original source and reference year.", "/");

import ColumnCards from "@/components/ColumnCards";
import { publishedColumns } from "@/lib/columns";
import { publishedCharts } from "@/lib/charts";
import DailyChartCard from "@/components/DailyChartCard";
import FooterFaq from "@/components/FooterFaq";
import ReadingGuideCards from "@/components/ReadingGuideCards";
import { publishedThemes, themeRankings } from "@/lib/theme-content";
import { FollowBlock } from "@/components/ShareFollow";
import SearchForm from "@/components/SearchForm";
import GlobeExplorer from "@/components/GlobeExplorer";
import RandomRankingCards from "@/components/RandomRankingCards";
import CrossInsights from "@/components/CrossInsights";
import { HistoricalChanges, LatestDiscoveries, UnexpectedRankings } from "@/components/HomeDiscoveries";
import { Suspense } from "react";
import { allRankings, countrySummaries } from "@/lib/data";
import { isPopularRanking, latestHomeRankings, popularHomeRankings } from "@/lib/home-rankings";
import Link from "next/link";
import { toRankingCard, toRankingCards } from "@/lib/ranking-card";

const KEY_RANKING_IDS = ["gdp-nominal", "gdp-per-capita", "happiness", "big-mac", "internet-speed-fixed", "corruption-perceptions"];

export default function HomePage() {
  const countries = countrySummaries();
  const all = allRankings();
  // Country-specific rankings (US states…) live on their country page; the home page shows the world ones.
  const rankings = all.filter((r) => !r.scope);
  const latestRankings = latestHomeRankings(rankings);
  const popularRankings = popularHomeRankings(rankings);
  // The first screen leads with a handful of widely searched rankings; the rest stay in the popular grid below.
  const keyRankings = KEY_RANKING_IDS.map((id) => rankings.find((r) => r.id === id)).filter((r) => r !== undefined).map((r) => toRankingCard(r));
  const keyIds = new Set(keyRankings.map((r) => r.id));
  const today = publishedCharts()[0];
  return (
    <>
      <section className="hero center home-hero" aria-labelledby="home-headline">
        <h1 id="home-headline">
          See the world <em>through its rankings.</em>
        </h1>
        <p>{all.length.toLocaleString("en-US")} rankings across {countries.length} countries, drawn as maps, charts and stories — each traced to its original source and reference year.</p>
        <SearchForm hero />
      </section>


      {/* Above the fold: today's graphic, the latest rankings and the theme series. */}
      <section className="home-feature" aria-label="Today on AllRanks">
        {today && <div className="home-feature-chart">
          <div className="reading-guides-heading columns-heading">
            <h2 id="home-daily-chart-title">Today’s chart</h2>
            <Link href="/charts">All daily charts →</Link>
          </div>
          <DailyChartCard chart={today} priority />
        </div>}
        {/* Like a publisher's front page: today's graphic, then the newest rankings, before anything derived from them
            ("Inside the newest rankings"). Current editions only, newest first (src/lib/home-rankings.ts latestHomeRankings). */}
        <div className="home-feature-latest">
          <div className="reading-guides-heading columns-heading">
            <h2 id="home-latest-title">Latest rankings</h2>
            <Link href="/latest">All latest rankings →</Link>
          </div>
          <RandomRankingCards rankings={toRankingCards(latestRankings)} shuffle={false} className="home-latest-cards" />
        </div>
        <div className="home-feature-themes">
          <div className="reading-guides-heading columns-heading">
            <h2 id="home-themes-title">Theme series</h2>
            <Link href="/themes">All themes →</Link>
          </div>
          <ol className="home-theme-list">{publishedThemes().map((t) => <li key={t.id}>
            <Link href={`/themes/${t.id}`}>
              <span className="theme-icon" aria-hidden="true">{t.icon}</span>
              <span><strong>{t.title}</strong><span className="muted">{t.dek}</span><span className="home-theme-count">{themeRankings(t).length} rankings read together →</span></span>
            </Link>
          </li>)}</ol>
        </div>
        <FollowBlock compact />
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

      <LatestDiscoveries rankings={rankings} />
      <CrossInsights rankings={rankings} />
      <UnexpectedRankings rankings={rankings} />
      {/* Annual source series are fetched (cached for a day); the section streams in and is dropped if a source is slow. */}
      <Suspense fallback={null}><HistoricalChanges rankings={rankings} /></Suspense>

      <ReadingGuideCards limit={3} />


      <h2 className="section">Popular rankings</h2>
      <RandomRankingCards rankings={toRankingCards(popularRankings.filter((r) => !keyIds.has(r.id)).slice(0, 15))} limit={15} rerollOnRestore className="popular-ranking-cards" />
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
