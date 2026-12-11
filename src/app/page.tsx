import { HOME_TITLE } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(HOME_TITLE, "World rankings drawn as maps, charts and data stories — GDP, happiness, universities, prices and more, each traced to its original source and reference year.", "/");

import { publishedColumns } from "@/lib/columns";
import RankingCard from "@/components/RankingCard";
import { FrontColumns, FrontFeature, FrontFeaturedStory, FrontLabel, FrontLead, FrontRow, FrontTile } from "@/components/HomeFront";
import { featuredStory } from "@/lib/featured-story";
import { anyPosterUrl } from "@/lib/poster-spec";
import { getCategory } from "@/lib/categories";
import { publishedCharts } from "@/lib/charts";
import FooterFaq from "@/components/FooterFaq";
import ReadingGuideCards from "@/components/ReadingGuideCards";
import { publishedThemes, themeRankings } from "@/lib/theme-content";
import { FollowBlock } from "@/components/ShareFollow";
import GlobeExplorer from "@/components/GlobeExplorer";
import CountrySearch from "@/components/CountrySearch";
import countryList from "../../data/countries.json";

// Other names a reader may type ("USA", "Republic of Korea", "한국"), from the country list: aliases, ISO-3 code, official name.
const countryAliases = new Map((countryList as { code: string; code3?: string; official?: string; aliases?: string[] }[])
  .map((c) => [c.code, [...(c.aliases ?? []), ...(c.code3 ? [c.code3] : []), ...(c.official ? [c.official] : [])]]));
import CrossInsights from "@/components/CrossInsights";
import { HistoricalChanges, LatestDiscoveries, UnexpectedRankings } from "@/components/HomeDiscoveries";
import { Suspense } from "react";
import { allRankings, countrySummaries, getRanking } from "@/lib/data";
import { allLatestRankings, isPopularRanking, latestHomeRankings, popularHomeRankings } from "@/lib/home-rankings";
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
  // Every slot shows a different ranking: latest (left 6 + centre 3), popular (right 6), then the feed of other current editions.
  const latestCards = toRankingCards(latestRankings);
  const shown = new Set(latestRankings.map((r) => r.id));
  const popularCards = toRankingCards(popularRankings.filter((r) => !shown.has(r.id) && !keyIds.has(r.id)).slice(0, 6));
  for (const r of popularCards) shown.add(r.id);
  const feed = toRankingCards(allLatestRankings(rankings).filter((r) => !shown.has(r.id)).slice(0, 8));
  // Columns lead the page after the featured story and today's chart: the analysis, not the directory, comes first.
  const columns = publishedColumns().slice(0, 3).map((column) => {
    const r = getRanking(column.rankingIds[0] ?? "");
    return { column, poster: r ? anyPosterUrl(r, undefined, true) : undefined, category: r ? getCategory(r.category)?.name : undefined };
  });
  const featured = featuredStory();
  return (
    <>
      {/* A publisher's front page: no big hero, the stories start at the top. The H1 keeps the page's claim and the counts. */}
      <section className="home-intro" aria-labelledby="home-headline">
        <h1 id="home-headline">See the world <em>through its rankings.</em></h1>
        <p>{all.length.toLocaleString("en-US")} rankings across {countries.length} countries, drawn as maps, charts and stories — each traced to its original source and reference year.</p>
      </section>

      {/* Information hierarchy: featured story → today's visual discovery → visual essays & columns → themes → latest &
          popular rankings. Stories first; the directory of rankings comes after them. */}
      {featured && <FrontFeaturedStory story={featured} />}

      <section className="front front-today" aria-labelledby="home-daily-chart-title">
        <div className="front-main">
          <FrontLabel id="home-daily-chart-title" title="Today’s visual discovery" href="/charts" more="All daily charts" />
          {today ? <FrontFeature chart={today} /> : latestCards[6] && <FrontLead r={latestCards[6]} />}
        </div>
        {columns.length > 0 && <div className="front-essays" aria-labelledby="home-columns-title">
          <FrontLabel id="home-columns-title" title="Visual essays & columns" href="/columns" more="All columns" />
          <FrontColumns columns={columns} />
        </div>}
      </section>

      {/* The series band: theme reports, read across several rankings. */}
      <section className="theme-band" aria-labelledby="home-themes-title">
        <div className="theme-band-inner">
          <div className="theme-band-intro">
            <h2 id="home-themes-title">Explore by theme</h2>
            <p>Several rankings read together, each answering one question.</p>
            <Link className="theme-band-link" href="/themes">All themes →</Link>
          </div>
          <ol className="theme-band-list">{publishedThemes().map((t) => <li key={t.id}>
            <Link href={`/themes/${t.id}`}>
              <span className="theme-icon" aria-hidden="true">{t.icon}</span>
              <strong>{t.title}</strong>
              <span className="theme-band-dek">{t.dek}</span>
              <span className="home-theme-count">{themeRankings(t).length} rankings →</span>
            </Link>
          </li>)}</ol>
        </div>
      </section>

      {/* Latest & popular rankings: the numbered latest index beside the newest stories, then the popular tiles. */}
      <section className="front front-rankings" aria-label="Latest and popular rankings">
        <div className="front-main" aria-labelledby="home-latest-more-title">
          <FrontLabel id="home-latest-more-title" title="Latest & popular rankings" href="/latest" more="All latest" />
          <ol className="front-list">{latestCards.slice(today ? 6 : 7, 9).map((r) => <FrontRow key={r.id} r={r} wide />)}</ol>
        </div>
        <div className="front-latest" aria-labelledby="home-latest-title">
          <FrontLabel id="home-latest-title" title="Latest" href="/latest" />
          <ol className="front-list front-index">{latestCards.slice(0, 6).map((r, i) => <FrontRow key={r.id} r={r} n={i + 1} />)}</ol>
        </div>
      </section>

      <section className="popular-strip" aria-labelledby="home-popular-title">
        <FrontLabel id="home-popular-title" title="Popular" href="/popular" />
        <ol className="tile-grid">{popularCards.map((r, i) => <FrontTile key={r.id} r={r} n={i + 1} />)}</ol>
      </section>

      {/* More rankings with a sidebar: follow, key rankings and the newest columns. */}
      <div className="more-feed">
        <section className="more-main" aria-labelledby="home-more-title">
          <FrontLabel id="home-more-title" title="More rankings" />
          <div className="cards ranking-rows">{feed.map((r) => <RankingCard key={r.id} ranking={r} />)}</div>
          <div className="more-rankings"><Link className="more-rankings-link" href="/latest">More rankings</Link></div>
        </section>
        <aside className="more-side" aria-label="Follow and key rankings">
          <FollowBlock compact />
          <section className="home-key-rankings" aria-labelledby="home-key-title">
            <FrontLabel id="home-key-title" title="Key rankings" href="/popular" />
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
        </aside>
      </div>

      {/* Explore by country: a section of its own, headed by the country search, with the globe under it. */}
      <section className="country-explore" aria-labelledby="home-countries-title">
        <div className="country-explore-head">
          <div>
            <h2 id="home-countries-title">Explore by country</h2>
            <p>Every ranking a country appears in, and where it comes first. Search, or spin the globe and tap a flag.</p>
          </div>
          <CountrySearch countries={countries.map((c) => ({ code: c.code, name: c.name, flag: c.flag, count: c.appearances.length, aliases: countryAliases.get(c.code) }))} />
        </div>
        <GlobeExplorer countries={countries.map(({ appearances, regional: _regional, ...country }) => ({
          ...country,
          appearanceCount: appearances.length,
          // Previews lead with widely known rankings (GDP, happiness…) before niche indicators.
          appearances: [...appearances.filter((a) => isPopularRanking(a.id)), ...appearances.filter((a) => !isPopularRanking(a.id))].slice(0, 6),
        }))} />
      </section>

      <LatestDiscoveries rankings={rankings} />
      <CrossInsights rankings={rankings} />
      <UnexpectedRankings rankings={rankings} />
      {/* Annual source series are fetched (cached for a day); the section streams in and is dropped if a source is slow. */}
      <Suspense fallback={null}><HistoricalChanges rankings={rankings} /></Suspense>

      <ReadingGuideCards limit={3} />


      <FooterFaq />
    </>
  );
}
