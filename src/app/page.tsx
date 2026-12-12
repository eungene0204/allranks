import { HOME_TITLE } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(HOME_TITLE, "World rankings drawn as maps, charts and data stories — GDP, happiness, universities, prices and more, each traced to its original source and reference year.", "/");

import { publishedColumns } from "@/lib/columns";
import RankingCard from "@/components/RankingCard";
import { FrontColumns, FrontFeature, FrontFeaturedStory, FrontStoryStrip, FrontLabel, FrontLead, FrontRow, FrontTile } from "@/components/HomeFront";
import { featuredStory } from "@/lib/featured-story";
import { storyStrip } from "@/lib/story-strip";
import { anyPosterUrl } from "@/lib/poster-spec";
import { getCategory } from "@/lib/categories";
import { publishedCharts } from "@/lib/charts";
import FooterFaq from "@/components/FooterFaq";
import ReadingGuideCards from "@/components/ReadingGuideCards";
import { publishedThemes, themeRankings } from "@/lib/theme-content";
import { FollowBlock } from "@/components/ShareFollow";
import GlobeExplorer from "@/components/GlobeExplorer";
import { globeLayers } from "@/lib/globe-layers";
import CountrySearch from "@/components/CountrySearch";
import countryList from "../../data/countries.json";

// Other names a reader may type ("USA", "Republic of Korea", "한국"), from the country list: aliases, ISO-3 code, official name.
const countryAliases = new Map((countryList as { code: string; code3?: string; official?: string; aliases?: string[] }[])
  .map((c) => [c.code, [...(c.aliases ?? []), ...(c.code3 ? [c.code3] : []), ...(c.official ? [c.official] : [])]]));
import CrossInsights from "@/components/CrossInsights";
import { HistoricalChanges, LatestDiscoveries, UnexpectedRankings } from "@/components/HomeDiscoveries";
import { Suspense } from "react";
import { allRankings, countryInfo, countrySummaries, getRanking } from "@/lib/data";
import { allLatestRankings, isPopularRanking, latestHomeRankings, popularHomeRankings } from "@/lib/home-rankings";
import Link from "next/link";
import { toRankingCard, toRankingCards } from "@/lib/ranking-card";
import { CardTop3 } from "@/components/RankingCard";
import { homeContrastPicks } from "@/lib/home-contrasts";
import { columnDay } from "@/lib/columns";

import GuessQuiz from "@/components/GuessQuiz";
import { guessQuiz } from "@/lib/guess-quiz";
import { ContrastQuestion, HomeHook, LeaderSplitInterlude } from "@/components/HomeContrasts";
import { Fragment } from "react";
import ScrollStory from "@/components/ScrollStory";
import { PRICE_STORY_IDS, priceStory } from "@/lib/price-story";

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
  // Every slot shows a different ranking: latest (the numbered index), popular (three posters, then tiles), then the feed of other current editions.
  const latestCards = toRankingCards(latestRankings);
  // Today's chart already shows its ranking at the top: the popular list skips it.
  const shown = new Set([...latestRankings.map((r) => r.id), ...(today ? [today.rankingId] : [])]);
  const popularCards = toRankingCards(popularRankings.filter((r) => !shown.has(r.id) && !keyIds.has(r.id)).slice(0, 9));
  for (const r of popularCards) shown.add(r.id);
  // "Just published": the newest editions in order, all but the one the lead slot shows when there is no daily chart.
  const latestIndex = latestCards.filter((_, i) => today || i !== 6).slice(0, 6);
  const feed = toRankingCards(allLatestRankings(rankings).filter((r) => !shown.has(r.id)).slice(0, 8));
  // Columns lead the page after the featured story and today's chart: the analysis, not the directory, comes first.
  const columns = publishedColumns().slice(0, 3).map((column) => {
    const r = getRanking(column.rankingIds[0] ?? "");
    return { column, poster: r ? anyPosterUrl(r, undefined, true) : undefined, category: r ? getCategory(r.category)?.name : undefined };
  });
  const featured = featuredStory();
  // A different theme from the featured story's, so the two lead stories never tell the same series on one day.
  const strip = storyStrip(rankings, featured?.theme.id);
  // The hook and the interludes: contrasts between two lists of the same countries, none repeating a ranking the featured
  // story or the strip already tells (src/lib/home-contrasts.ts).
  // The scroll story: one discovery per scroll, from the Big Mac's #1 to the reader's own country (src/lib/price-story.ts).
  const story = priceStory(rankings, (c) => countryInfo(c)?.name);
  const contrasts = homeContrastPicks(rankings, (c) => countryInfo(c)?.name, columnDay(),
    [...(story ? Object.values(PRICE_STORY_IDS) : []), ...(featured ? (featured.kind === "share" ? [featured.ranking.id] : featured.profile.cols.map((c) => c.id)) : []), ...(strip?.tracks.map((t) => t.ranking.id) ?? [])]);
  const [split1, split2] = contrasts.splits;
  const layers = globeLayers(rankings);
  // The quiz asks about a ranking nothing above or right below it already answers: not the featured story, the strip, the
  // hook, the scroll story, or the globe's default layer (which labels its #1). The server renders one quiz; the browser swaps
  // in a random one.
  const quizExclude = [
    ...(story ? Object.values(PRICE_STORY_IDS) : []),
    ...(featured ? (featured.kind === "share" ? [featured.ranking.id] : featured.profile.cols.map((c) => c.id)) : []),
    ...(strip?.tracks.map((t) => t.ranking.id) ?? []),
    ...(contrasts.hook ? [contrasts.hook.a.id, contrasts.hook.b.id] : []),
    ...(layers[0] ? [layers[0].id] : []),
  ];
  const quiz = guessQuiz(rankings, columnDay(), quizExclude);
  return (
    <>
      {/* A publisher's front page: the H1 is a slim masthead (the claim and the counts), and the first thing to read is
          the featured story — a short question over the chart that answers it — not the size of the catalogue. */}
      <section className="home-intro" aria-labelledby="home-headline">
        <h1 id="home-headline">See the world <em>through its rankings.</em></h1>
        <p>{all.length.toLocaleString("en-US")} rankings · {countries.length} countries · every number traced to its source.</p>
      </section>
      {/* The first story is the featured one: a short question and the chart that answers it, then today's contrast. */}
      {featured && <FrontFeaturedStory story={featured} />}
      {contrasts.hook && <HomeHook c={contrasts.hook} />}
      {story && <ScrollStory story={story} id="price-story-title" links={[
        { href: `/ranking/${PRICE_STORY_IDS.price}#next-questions`, label: "Keep asking →" },
        ...(story.reader ? [{ href: `/country/${story.reader.code}`, label: `${story.reader.name}’s rankings →` }] : []),
        { href: "#home-countries-title", label: "Find your country" },
        { href: `/country/${story.lead.code}`, label: story.lead.name },
      ]} />}

      {/* Information hierarchy: featured story → story strip (two countries across three measures) → today's visual discovery → visual essays & columns → themes → latest &
          popular rankings → the globe coloured by a ranking → findings. Stories first; the directory of rankings comes after them. */}
      {/* The thread from one measure to the next: two countries followed across growth, income and prices. */}
      {strip && <FrontStoryStrip strip={strip} />}

      {/* Guess first: the reader commits to an answer before the data shows it (src/lib/guess-quiz.ts). */}
      {quiz && <GuessQuiz quiz={quiz} exclude={quizExclude} />}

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

      {/* Popular beside latest, each list named for what it is: the popular three with their posters full width, the newest
          editions as a numbered index. The rest of the popular picks follow as tiles. */}
      <section className="front front-rankings" aria-label="Popular and newest rankings">
        <div className="front-main" aria-labelledby="home-popular-lead-title">
          <FrontLabel id="home-popular-lead-title" title="Popular rankings" href="/popular" more="All popular" note="Hand-picked, high-interest topics" />
          <ol className="front-list front-popular">{popularCards.slice(0, 3).map((r) => <FrontRow key={r.id} r={r} wide />)}</ol>
        </div>
        <div className="front-latest" aria-labelledby="home-latest-title">
          <FrontLabel id="home-latest-title" title="Just published" href="/latest" more="All latest" note="Newest editions first" />
          <ol className="front-list front-index">{latestIndex.map((r, i) => <FrontRow key={r.id} r={r} n={i + 1} />)}</ol>
        </div>
      </section>

      {/* Interludes break the card rhythm: a question to answer, then two lists with different #1s. */}
      {contrasts.question && <ContrastQuestion c={contrasts.question} />}

      {popularCards.length > 3 && <section className="popular-strip" aria-labelledby="home-popular-title">
        <FrontLabel id="home-popular-title" title="More popular rankings" href="/popular" />
        <ol className="tile-grid">{popularCards.slice(3).map((r, i) => <FrontTile key={r.id} r={r} n={i + 4} />)}</ol>
      </section>}

      {split1 && <LeaderSplitInterlude s={split1} cardA={toRankingCard(split1.a)} cardB={toRankingCard(split1.b)} />}

      {/* More rankings with a sidebar: follow, key rankings and the newest columns. */}
      <div className="more-feed">
        <section className="more-main" aria-labelledby="home-more-title">
          <FrontLabel id="home-more-title" title="More rankings" />
          <div className="cards ranking-rows">{feed.map((r, i) => <Fragment key={r.id}>
            <RankingCard ranking={r} />
            {/* Four rows in, a second pair of lists breaks the column before the eye starts skimming. */}
            {i === 3 && split2 && <LeaderSplitInterlude s={split2} cardA={toRankingCard(split2.a)} cardB={toRankingCard(split2.b)} />}
          </Fragment>)}</div>
          <div className="more-rankings"><Link className="more-rankings-link" href="/latest">More rankings</Link></div>
        </section>
        <aside className="more-side" aria-label="Follow and key rankings">
          <FollowBlock compact />
          <section className="home-key-rankings" aria-labelledby="home-key-title">
            <FrontLabel id="home-key-title" title="Key rankings" href="/popular" />
            <ol className="key-ranking-list">
              {/* Each key ranking with its top three as bars: the size of #1's lead reads before the click. */}
              {keyRankings.map((r) => {
                const leader = r.top[0];
                return (
                  <li key={r.id}>
                    <Link href={`/ranking/${r.id}`}>
                      <span className="key-icon" aria-hidden="true">{r.icon}</span>
                      <span className="key-body">
                        <span className="key-title">{r.title}</span>
                        {r.top.length >= 2 ? <CardTop3 r={r} mini /> : leader && <span className="key-leader">#1 {leader.flag} {leader.name} · {leader.formatted}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        </aside>
      </div>

      {/* The world as data, after the ranking lists and right above the findings: the globe coloured by one widely known ranking (tabs switch it), its #1
          labelled, with the country search beside it. */}
      <section className="country-explore" aria-labelledby="home-countries-title">
        <div className="country-explore-head">
          <div>
            <h2 id="home-countries-title">The world, ranked</h2>
            <p>One ranking painted across the globe: the stronger a country’s colour, the nearer it is to #1. Switch the measure, spin the globe, or tap a country to see every ranking it appears in.</p>
          </div>
          <CountrySearch countries={countries.map((c) => ({ code: c.code, name: c.name, flag: c.flag, count: c.appearances.length, aliases: countryAliases.get(c.code) }))} />
        </div>
        <GlobeExplorer layers={layers} countries={countries.map(({ appearances, regional: _regional, ...country }) => ({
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
