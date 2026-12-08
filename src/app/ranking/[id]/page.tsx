import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import Breadcrumbs from "@/components/Breadcrumbs";
import { pageMetadata, pageSchema } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import RankingCorrelations from "@/components/RankingCorrelations";
import RankingComparison from "@/components/RankingComparison";
import RankingReading, { RankingCoverage } from "@/components/RankingReading";
import { supportsSnapshotComparison } from "@/lib/ranking-content";
import RankingHistory from "@/components/RankingHistory";
import RankingContext from "@/components/RankingContext";
import RecommendedRankings from "@/components/RecommendedRankings";
import RankingViz from "@/components/RankingViz";
import RankingTable from "@/components/RankingTable";
import RankingShare from "@/components/RankingShare";
import { anyPosterUrl } from "@/lib/poster-spec";
import SourceLine from "@/components/SourceLine";
import { getCategory } from "@/lib/categories";
import { allRankings, getRanking } from "@/lib/data";
import { flagEmoji, ranked } from "@/lib/format";
import { rankingSearchTitle, rankingSnippet, rankingSummary } from "@/lib/insights";
import { rankingCitation, rankingHeadline, rankingPlainSummary, rankingTakeaways } from "@/lib/story";
import { canonicalUrl } from "@/lib/seo";
import RankingTiers from "@/components/RankingTiers";
import ShareFollow from "@/components/ShareFollow";
import RankingDivergence from "@/components/RankingDivergence";
import RankingMovers from "@/components/RankingMovers";
import { themesForRanking } from "@/lib/themes";
import { latestHomeRankings, popularHomeRankings } from "@/lib/home-rankings";
import { supportsHistory } from "@/lib/ranking-history";
import type { Ranking } from "@/lib/types";

function datasetLicense(license: string | undefined) {
  if (license === "CC BY 4.0" || /^CC BY 4\.0 \((GeoNames|Epoch AI|Our World in Data)\)$/.test(license ?? "")) {
    return "https://creativecommons.org/licenses/by/4.0/";
  }
  if (/^CC0 1\.0 \((OpenAlex|Wikidata)\)$/.test(license ?? "")) return "https://creativecommons.org/publicdomain/zero/1.0/";
  if (license === "Open Government Licence v3.0") return "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";
  if (license === "Public domain (OurAirports)") return "https://ourairports.com/data/";
}

function rankingSchema(r: Ranking, path: string) {
  const page = pageSchema(path, r.title);
  const license = datasetLicense(r.source.license);
  if (!license || !r.source.url) return { "@context": "https://schema.org", ...page };
  const datasetId = `${page.url}#dataset`;
  return { "@context": "https://schema.org", "@graph": [
    { ...page, mainEntity: { "@id": datasetId } },
    { "@type": "Dataset", "@id": datasetId, name: r.title, description: r.desc, url: page.url,
      inLanguage: page.inLanguage, temporalCoverage: String(r.asOf ?? r.year), license, citation: r.source.url,
      isBasedOn: { "@type": "CreativeWork", name: r.source.name, url: r.source.url },
      publisher: page.publisher, mainEntityOfPage: { "@id": page["@id"] } },
  ] };
}

type Props = { params: Promise<{ id: string }> };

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
  const takeaways = rankingTakeaways(r);
  const headline = rankingHeadline(r);
  const themes = themesForRanking(r.id);
  return (
    <>
      <JsonLd data={rankingSchema(r, path)} />
      <div className="page-head">
        <Breadcrumbs items={[{ name: c.name, path: `/category/${c.id}` }, { name: r.title, path }]} />
        {/* The conclusion is the headline; the ranking's own title stays inside the H1 as its kicker, so the topic keywords remain. */}
        <h1 className="ranking-h1">
          <span className="ranking-kicker">{r.title}</span>
          {headline !== r.title && <span className="ranking-headline">{headline}</span>}
        </h1>
      </div>
      {themes.length > 0 && <div className="meta">
        {themes.map((t) => <Link key={t.id} className="chip" href={`/themes/${t.id}`}>{t.icon} Part of the theme: {t.title} →</Link>)}
      </div>}
      {r.scope && <div className="meta">
          <Link className="chip" href={`/country/${r.scope}`}>
            {flagEmoji(r.scope)} See all of this country’s rankings →
          </Link>
      </div>}
      <figure className="ranking-hero">
        <RankingViz ranking={r} />
        <figcaption>
          {takeaways.length > 0 && <section className="ranking-takeaways" aria-labelledby="takeaways-title">
            <h2 id="takeaways-title">Key takeaways</h2>
            <ul>{takeaways.map((line) => <li key={line}>{line}</li>)}</ul>
          </section>}
          <p className="muted ranking-hero-meta">Reference: {r.asOf ?? r.year} · Unit: {r.unit} · {r.items.length} listed entries.
            {hasHistory && <>{" "}<a className="history-jump" href="#ranking-history-title">See how this changed year by year ↓</a></>}
          </p>
          <SourceLine ranking={r} />
        </figcaption>
      </figure>
      <RankingShare id={r.id} title={r.title} rows={Math.min(r.items.length, 10)} summary={rankingPlainSummary(r, canonicalUrl(path))} citation={rankingCitation(r, canonicalUrl(path))}
        postText={`Ranked: ${r.title}${headline !== r.title ? ` — ${headline}` : ""}`} poster={anyPosterUrl(r, "tall")} xImage={anyPosterUrl(r)} />
      <section className="ranking-summary" aria-labelledby="ranking-summary-title">
        <h2 id="ranking-summary-title">At a glance</h2>
        <p>
          {rankingSummary(r)} The data come from{" "}
          {r.source.url ? <a href={r.source.url}>{r.source.name}</a> : r.source.name}.
        </p>
      </section>
      <RankingTiers ranking={r} />
      {supportsSnapshotComparison(r) && <RankingComparison key={r.id} entries={ranked(r).map((entry) => ({ name: entry.name, value: entry.value, position: entry.rank }))} format={{ prefix: r.prefix, suffix: r.suffix, decimals: r.decimals, unit: r.unit }} period={r.asOf ?? String(r.year)} />}
      <RankingTable ranking={r} />
      {hasHistory && <RankingHistory id={r.id} title={r.title} order={r.order} defaultCountry={r.items[0].country!} format={{ prefix: r.prefix, suffix: r.suffix, decimals: r.decimals, unit: r.unit }} countries={r.items.flatMap((item) => item.country ? [{ code: item.country, name: item.name }] : []).sort((a, b) => a.name.localeCompare(b.name))} />}
      {hasHistory && <RankingMovers id={r.id} format={{ prefix: r.prefix, suffix: r.suffix, decimals: r.decimals, unit: r.unit }} />}
      <RankingDivergence ranking={r} />

      {r.id === "rolling-stone-best-rock-songs-21st-century-2026" && <section className="ranking-summary" aria-labelledby="rock-reading-title">
        <h2 id="rock-reading-title">How to read this list</h2>
        <p>Rolling Stone selected and ordered these 200 songs across a broad range of rock styles. The positions express the magazine’s editorial judgment; they are not measurements of sales, streams or the size of the difference between songs. The publisher’s list also includes songs it dates to 2000, and the years below reproduce its labels.</p>
      </section>}
      <RankingCoverage ranking={r} />
      <RankingCorrelations ranking={r} />
      <RankingReading ranking={r} />
      <RankingContext ranking={r} />
      <ShareFollow path={path} title={headline !== r.title ? `${r.title}: ${headline}` : r.title} />
      <RecommendedRankings ranking={r} />
    </>
  );
}
