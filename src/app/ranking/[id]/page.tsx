import type { Metadata } from "next";
import { contentModified } from "@/lib/content-version";
import { Suspense } from "react";
import RankingHistoryStory from "@/components/RankingHistoryStory";
import JsonLd from "@/components/JsonLd";
import Breadcrumbs from "@/components/Breadcrumbs";
import { pageMetadata, pageSchema } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import RankingCorrelations from "@/components/RankingCorrelations";
import RankingComparison from "@/components/RankingComparison";
import RankingReading from "@/components/RankingReading";
import RankingStoryBeat from "@/components/RankingStoryBeat";
import { supportsSnapshotComparison } from "@/lib/ranking-content";
import RankingHistory from "@/components/RankingHistory";
import RankingContext from "@/components/RankingContext";
import PairedMeasure from "@/components/PairedMeasure";
import RecommendedRankings from "@/components/RecommendedRankings";
import RankingViz, { vizHighlightsFocus } from "@/components/RankingViz";
import { pickViz } from "@/lib/viz";
import { rankingOpening } from "@/lib/ranking-opening";
import RankingTable from "@/components/RankingTable";
import RankingShare from "@/components/RankingShare";
import { anyPosterUrl } from "@/lib/poster-spec";
import SourceLine from "@/components/SourceLine";
import { sourceCredit } from "@/lib/publishers";
import { EDITORIAL_BYLINE } from "@/lib/site";
import { getCategory } from "@/lib/categories";
import { publishedColumns, columnPath } from "@/lib/columns";
import { categoryTopics, topicPath } from "@/lib/directory";
import { allRankings, countryInfo, getRanking } from "@/lib/data";
import ScrollStory from "@/components/ScrollStory";
import { rankingScrollStory, storyAnswers } from "@/lib/scroll-story";
import { perPersonStory } from "@/lib/per-person-story";
import PerPersonStory from "@/components/PerPersonStory";
import { narrativeEdges } from "@/lib/narrative-graph";
import { flagEmoji, ranked, valueDigits } from "@/lib/format";
import { classifySemantics, LOW_CONFIDENCE } from "@/lib/semantics";
import { rankingSearchTitle, rankingSnippet, rankingSummary } from "@/lib/insights";
import { rankingCitation, rankingInsightList, rankingPlainSummary, rankingStory } from "@/lib/story";
import { entityNoun } from "@/lib/insight-engine";
import { canonicalUrl } from "@/lib/seo";
import { Bridge, ExplainerBlock, KeyTakeaways, StoryMore, StoryResolution, StoryStage } from "@/components/RankingNarrative";
import QuestionTrail from "@/components/QuestionTrail";
import { questionTrail } from "@/lib/question-graph";
import { topic } from "@/lib/question-topics";
import StoryMetrics from "@/components/StoryMetrics";
import { rankingNarrative } from "@/lib/narrative";
import PinCountry from "@/components/PinCountry";
import StoryArrival from "@/components/StoryArrival";
import { rankingGlance } from "@/lib/glance";
import ShareFollow from "@/components/ShareFollow";
import RankingMovers from "@/components/RankingMovers";
import { themesForRanking } from "@/lib/themes";
import { latestHomeRankings, popularHomeRankings } from "@/lib/home-rankings";
import { supportsHistory, supportsMovers } from "@/lib/ranking-history";
import type { Ranking } from "@/lib/types";

// Typography follows the kind of data (requirement 8): markets and economic figures read "precise" (tabular, compact, sans),
// society and culture read "editorial" (serif display headline). The history block adds its own timeline styling.
const PRECISE = new Set(["economy", "markets", "energy", "tech", "ai"]);
const tone = (r: Ranking) => (PRECISE.has(r.category) ? "precise" : "editorial");

function datasetLicense(license: string | undefined) {
  if (license === "CC BY 4.0" || /^CC BY 4\.0 \((GeoNames|Epoch AI|Our World in Data)\)$/.test(license ?? "")) {
    return "https://creativecommons.org/licenses/by/4.0/";
  }
  if (/^CC0 1\.0 \((OpenAlex|Wikidata)\)$/.test(license ?? "")) return "https://creativecommons.org/publicdomain/zero/1.0/";
  if (license === "Open Government Licence v3.0") return "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";
  if (license === "Public domain (OurAirports)") return "https://ourairports.com/data/";
}

const BYLINE_DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

function rankingSchema(r: Ranking, path: string) {
  // Who is responsible for the page and when it last changed: the editorial desk (an Organization, never an invented person).
  const page = { ...pageSchema(path, r.title), author: { "@type": "Organization", name: EDITORIAL_BYLINE, url: canonicalUrl("/editorial-policy") }, dateModified: contentModified(r) };
  const license = datasetLicense(r.source.license);
  if (!license || !r.source.url) return { "@context": "https://schema.org", ...page };
  const datasetId = `${page.url}#dataset`;
  return { "@context": "https://schema.org", "@graph": [
    { ...page, mainEntity: { "@id": datasetId } },
    { "@type": "Dataset", "@id": datasetId, name: rankingSearchTitle(r), description: `${r.desc} ${rankingSummary(r)} AllRanks compiles this ordered table from the cited source.`, url: page.url,
      inLanguage: page.inLanguage, temporalCoverage: String(r.asOf ?? r.year), license, citation: r.source.url,
      isBasedOn: { "@type": "CreativeWork", name: r.source.name, url: r.source.url },
      variableMeasured: { "@type": "PropertyValue", name: r.title, unitText: r.unit },
      ...(r.scope && countryInfo(r.scope) ? { spatialCoverage: { "@type": "Place", name: countryInfo(r.scope)!.name } } : {}),
      creator: page.publisher, publisher: page.publisher, mainEntityOfPage: { "@id": page["@id"] } },
  ] };
}

type Props = { params: Promise<{ id: string }> };

/** Direction for the movers' wording, only when the semantic classifier is confident (src/lib/semantics.ts). */
function moverMeaning(r: Ranking) {
  const s = classifySemantics(r);
  return s.confidence >= LOW_CONFIDENCE ? { direction: s.direction } : {};
}

// Prebuild home selections; other valid rankings are rendered and cached on first request.
export const dynamicParams = true;

export function generateStaticParams() {
  const world = allRankings().filter((ranking) => !ranking.scope);
  return [...new Set([...latestHomeRankings(world), ...popularHomeRankings(world)].map((ranking) => ranking.id))]
    .map((id) => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = getRanking((await params).id);
  if (!r) notFound();
  // Link previews (X, Open Graph) show the infographic poster at 1200×630; rankings without one keep the share card.
  const title = `${rankingSearchTitle(r)} (${r.asOf ?? r.year})`;
  return pageMetadata(title, rankingSnippet(r), `/ranking/${r.id}`, anyPosterUrl(r, "og") ?? `/ranking/${r.id}/card`, `Infographic poster: ${title}`);
}

export default async function RankingPage({ params }: Props) {
  const r = getRanking((await params).id);
  if (!r) notFound();
  const c = getCategory(r.category)!;
  const path = `/ranking/${r.id}`;
  const hasHistory = supportsHistory(r);
  const story = rankingStory(r);
  const glance = rankingGlance(r);
  const headlineScore = rankingInsightList(r)[0]?.score ?? 0;
  const headline = story.text;
  // Title → key data → chart, each with its own job (src/lib/ranking-opening.ts). The waffle chart opens with the share in large type.
  const best = rankingInsightList(r)[0];
  const opening = rankingOpening(r, rankingInsightList(r), pickViz(r) === "waffle" && (best?.kind === "concentration" || best?.kind === "leader-share"));
  const themes = themesForRanking(r.id);
  const columns = publishedColumns().filter(c=>c.rankingIds.includes(r.id));
  const directoryTopic = categoryTopics(r.category).find(t=>t.rankings.some(o=>o.id===r.id));
  const focus = vizHighlightsFocus(r) ? story.focus : [];
  // The story (src/lib/narrative.ts, src/lib/story-plan.ts): main finding → the rest, most striking first → next questions, in an order and
  // length chosen from this ranking's own numbers; weaker analyses are folded under "More from the numbers".
  const arc = rankingNarrative(r);
  // One discovery per scroll (src/lib/scroll-story.ts), wherever the data carry it: #1 → its lead → a related list it also
  // leads → the twist → why both hold → South Korea when its place is a discovery. Rankings with too little to tell get none.
  // Where the order turns over once population is counted, that is the main story instead (src/lib/per-person-story.ts, FR-183).
  const perPerson = perPersonStory(r, getRanking("population"), (code) => countryInfo(code)?.name);
  const scroll = perPerson ? undefined : rankingScrollStory(r, narrativeEdges(r, allRankings()), (code) => countryInfo(code)?.name, allRankings());
  // The headline's country, carried to the next question's page ("Switzerland was #1 there; here it is #171").
  const lead = ranked(r).find((x) => x.country && story.focus.includes(x.name));
  const carry = lead?.country ? { code: lead.country, name: lead.name, rank: lead.rank, n: r.items.length } : undefined;
  const trail = questionTrail(r, allRankings(), (code) => countryInfo(code)?.name,
    perPerson?.answers ?? storyAnswers(scroll));
  const poster = anyPosterUrl(r, "tall");
  const widePoster = anyPosterUrl(r);
  // Three parts on one URL (no extra pages, so SEO and links are unchanged):
  //   Story       Hook → Hero → Key Takeaways → main finding → the rest, most striking first → next questions (adaptive per ranking)
  //   Explore     compare two entries, full table, history and movers, relations to other rankings
  //   Methodology sources, definition, kind of number, explanation and limits
  // Each section adds something the previous one did not say; sections with nothing to show render nothing.
  return (
    <div className="ranking-story" data-tone={tone(r)}>
      <JsonLd data={rankingSchema(r, path)} />
      <StoryMetrics kind="ranking" id={r.id} />
      <div className="page-head story-hook">
        <Breadcrumbs items={[{ name: c.name, path: `/category/${c.id}` }, { name: r.title, path }]} />
        {/* The title asks, the key data answer, the chart shows everyone. The conclusion sentence is the headline of the
            infographic poster, which opens from "Share this infographic", so the page never prints it twice (FR-182). */}
        <h1 className="ranking-h1">
          {opening.kicker && <span className="ranking-kicker">{opening.kicker}</span>}
          <span className="ranking-headline" data-long={opening.title.length > 70 || undefined}>{opening.title}</span>
        </h1>
        {(opening.rows.length > 0 || opening.figure) && <div className="key-data">
          {opening.rows.length > 0 && <ol className="key-rows" aria-label="Key figures">
            {opening.rows.map((x) => <li key={`${x.rank}-${x.name}`}>
              <span className="key-rank">#{x.rank}</span>
              <span className="key-name">{x.flag && <span aria-hidden="true">{x.flag} </span>}{x.name}</span>
              {x.value && <strong>{x.value}</strong>}
            </li>)}
          </ol>}
          {opening.figure && <p className="hook-figure"><strong>{opening.figure.value}</strong> <span>{opening.figure.caption}</span></p>}
        </div>}
        {opening.aside && <p className="key-sentence">{opening.aside}.</p>}
        {opening.sentence && <p className="key-sentence">{opening.sentence}.</p>}
        <p className="hook-meta">{r.editionYear && r.editionYear !== r.year ? `${r.editionYear} edition, ${r.asOf ?? r.year} data` : `Data for ${r.asOf ?? r.year}`} · {r.items.length} {r.items.length === 1 ? "entry" : entityNoun(r)} · Unit: {r.unit}
        </p>
        {/* Byline: who prepared the page, when, and from whose numbers (E-E-A-T). The desk links to how pages are checked. */}
        <p className="byline">
          By <Link href="/editorial-policy">{EDITORIAL_BYLINE}</Link> · Updated <time dateTime={contentModified(r)}>{BYLINE_DAY.format(new Date(contentModified(r)))}</time>
          {" "}· Data: {(() => { const c = sourceCredit(r.source); return c.publisherUrl ? <a href={c.publisherUrl} target="_blank" rel="noopener noreferrer">{c.publisher}</a> : c.publisher; })()}
        </p>
      </div>
      <div className="ranking-explainer ranking-direct-answer">
        <p>
          {rankingSummary(r)} The data come from{" "}
          {(() => { const c = sourceCredit(r.source); return <>
            {c.publisherUrl ? <a href={c.publisherUrl}>{c.publisher}</a> : c.publisher}
            {c.via && <>, read from <a href={c.via.url}>{c.via.name}’s compiled table</a></>}
          </>; })()}.
        </p>
      </div>
      {/* The live chart (HTML/SVG, real text, sized for the screen): every entry, right under the key data. */}
      <figure className="ranking-hero ranking-hero-lead">
        <RankingViz ranking={r} />
        <figcaption>
          {focus.length > 0 && <p className="ranking-hero-meta">Highlighted: {focus.join(", ")}. Every other entry is grey.</p>}
          <SourceLine ranking={r} note={false} />
        </figcaption>
      </figure>
      <div className="story-hook-tools">
        <StoryArrival id={r.id} title={r.title} period={String(r.asOf ?? r.year)} rows={glance?.rows ?? null} n={r.items.length} />
        {/* Share bar in the opening screen, right under the chart, at the same spot on every ranking: placed
            after the story it sat thousands of pixels down on long stories (military-spending) and readers never found it.
            The infographic poster opens from its first button. */}
        <RankingShare id={r.id} title={r.title} rows={Math.min(r.items.length, 10)} summary={rankingPlainSummary(r, canonicalUrl(path))} citation={rankingCitation(r, canonicalUrl(path))}
          postText={`Ranked: ${r.title}${headline !== r.title ? ` — ${headline}` : ""}`} poster={poster} widePoster={widePoster} posterAlt={`Infographic: ${r.title}${headline !== r.title ? `. ${headline}` : ""}`} xImage={anyPosterUrl(r, undefined, true)} />
        {/* At a glance: #1, the median and the gap, then the reader's pinned country on the same terms (src/lib/glance.ts). */}
        {glance && <dl className="glance" aria-label="At a glance">
          <div><dt>#1</dt><dd>{glance.leader.value}</dd><span>{glance.leader.name}</span></div>
          <div><dt>Median</dt><dd>{glance.median}</dd><span>half of the {glance.n} {glance.noun} are above, half below</span></div>
          <div><dt>{glance.gapTitle}</dt><dd className="glance-gap">{glance.gap}</dd><span>{glance.gapLabel}</span></div>
        </dl>}
        {glance?.rows && <PinCountry rows={glance.rows} n={glance.n} noun={glance.noun} />}
        {/* Story first, then the tools: readers who want the data jump straight to it (requirement: Story vs Explore). */}
        <nav className="story-nav" aria-label="On this page">
          <a href="#story">Story</a>
          <a href="#explore">Explore the data</a>
          {hasHistory && <a href="#ranking-history-title">How it changed</a>}
          <a href="#methodology">Sources &amp; methodology</a>
        </nav>
      </div>
      {themes.length > 0 && <div className="meta">
        {themes.map((t) => <Link key={t.id} className="chip" href={`/themes/${t.id}`}>{t.icon} Part of the theme: {t.title} →</Link>)}
      </div>}
      {(directoryTopic || columns.length > 0) && <nav className="directory-topic-links" aria-label="Related topics and analysis">
        {directoryTopic && <Link href={topicPath(directoryTopic)} prefetch={false}>{directoryTopic.name} rankings</Link>}
        {columns.map(c=><Link key={c.id} href={columnPath(c.id)} prefetch={false}>{c.title}</Link>)}
      </nav>}
      {r.scope && <div className="meta">
          <Link className="chip" href={`/country/${r.scope}`}>
            {flagEmoji(r.scope)} See all of this country’s rankings →
          </Link>
      </div>}
      {/* When the change over time is the stronger story it leads, before the snapshot chart; it streams in (Suspense). */}
      <span id="story" className="section-anchor" />
      {hasHistory && <Suspense fallback={null}><RankingHistoryStory ranking={r} slot="lead" headlineScore={headlineScore} /></Suspense>}
      {perPerson && <PerPersonStory story={perPerson} id="scroll-story-title" storyId={r.id} />}
      {scroll && <ScrollStory story={scroll} id="scroll-story-title" storyId={r.id} links={[
        { href: "#explore", label: "See the full table" },
        { href: `/country/${scroll.lead.code}`, label: scroll.lead.name },
      ]} />}
      {/* Key Takeaways (src/lib/takeaways.ts), then the story beats in the order the plan chose for this ranking. */}
      <KeyTakeaways points={arc.takeaways} summary={r.id === "rolling-stone-best-rock-songs-21st-century-2026" ? <p>Rolling Stone selected and ordered these 200 songs across a broad range of rock styles. The positions express the magazine’s editorial judgment; they are not measurements of sales, streams or the size of the difference between songs. The publisher’s list also includes songs it dates to 2000, and the years below reproduce its labels.</p> : null} />
      {arc.story.map((b) => (b === arc.twist ? <div key={b.key} className="story-twist">
        <StoryStage>The twist</StoryStage>
        <RankingStoryBeat ranking={r} beat={b} arc={arc} />
      </div> : <RankingStoryBeat key={b.key} ranking={r} beat={b} arc={arc} />))}
      {hasHistory && <Suspense fallback={null}><RankingHistoryStory ranking={r} slot="discovery" headlineScore={headlineScore} /></Suspense>}
      <StoryMore count={arc.more.length}>
        {arc.more.map((b) => <RankingStoryBeat key={b.key} ranking={r} beat={b} arc={arc} bridge={false} />)}
      </StoryMore>
      {/* One question leads to the next (src/lib/question-graph.ts): answered in place for country lists; other lists, and those
          with a shared #1, keep the plain links. */}
      {trail ? <QuestionTrail key={r.id} id={r.id} title={`${r.title} (${r.asOf ?? r.year})`} unit={topic(r.id)?.unit ?? r.unit} data={trail} /> : <StoryResolution next={arc.next} carry={carry} />}
      <span data-story-end aria-hidden="true" />
      <p id="explore" className="section-eyebrow">Explore the data</p>
      <Bridge text={arc.bridges.explore} />
      {supportsSnapshotComparison(r) && <RankingComparison key={r.id} entries={ranked(r).map((entry) => ({ name: entry.name, value: entry.value, position: entry.rank }))} format={{ prefix: r.prefix, suffix: r.suffix, decimals: r.decimals, unit: r.unit, digits: valueDigits(r) }} period={r.asOf ?? String(r.year)} />}
      <RankingTable ranking={r} noun={entityNoun(r)} />
      {hasHistory && <RankingHistory measure={classifySemantics(r).confidence >= LOW_CONFIDENCE ? classifySemantics(r).measure : null} id={r.id} title={r.title} order={r.order} defaultCountry={r.items[0].country!} format={{ prefix: r.prefix, suffix: r.suffix, decimals: r.decimals, unit: r.unit, digits: valueDigits(r) }} countries={r.items.flatMap((item) => item.country ? [{ code: item.country, name: item.name }] : []).sort((a, b) => a.name.localeCompare(b.name))} />}
      {supportsMovers(r) && <RankingMovers id={r.id} order={r.order} {...moverMeaning(r)} format={{ prefix: r.prefix, suffix: r.suffix, decimals: r.decimals, unit: r.unit, digits: valueDigits(r) }} />}
      <PairedMeasure ranking={r} />
      <RankingCorrelations ranking={r} />
      <p id="methodology" className="section-eyebrow">Sources &amp; methodology</p>
      {arc.reading && <ExplainerBlock section={arc.reading} />}
      {arc.background.map((s) => <ExplainerBlock key={s.heading} section={s} />)}
      <RankingContext ranking={r} />
      <RankingReading ranking={r} />
      <ShareFollow path={path} title={headline !== r.title ? `${r.title}: ${headline}` : r.title} />
      <RecommendedRankings ranking={r} exclude={trail ? trail.options.flatMap((q) => q.sources.map((s) => s.id)) : arc.next.map((e) => e.to.id)} />
    </div>
  );
}
