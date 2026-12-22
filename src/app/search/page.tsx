import type { Metadata } from "next";
import { pageMetadata, pageNumber } from "@/lib/seo";
import Link from "next/link";
import RankingCard from "@/components/RankingCard";
import CopyRankingLink from "@/components/CopyRankingLink";
import FreshnessBadge from "@/components/FreshnessBadge";
import { toRankingCards } from "@/lib/ranking-card";
import SearchForm from "@/components/SearchForm";
import { allRankings, searchCountries, searchEntries, searchRankings } from "@/lib/data";
import { semanticSearch } from "@/lib/semantic-search";
import { formatValue } from "@/lib/format";

type Props = { searchParams: Promise<{ q?: string | string[]; page?: string }> };

function searchQuery(raw: string | string[] | undefined) { return (Array.isArray(raw) ? raw[0] ?? "" : raw ?? "").trim(); }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const q = searchQuery(params.q);
  const page = pageNumber(params.page, Math.ceil(searchRankings(q).length / 48));
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (page > 1) query.set("page", String(page));
  return { ...pageMetadata(q ? `Search: ${q}${page > 1 ? ` — Page ${page}` : ""}` : "Search rankings", q ? `Find countries, rankings and entries matching “${q}” on AllRanks, with sources and reference years.` : "Search AllRanks by country, topic or entry name to find rankings with sources and reference years.", `/search${query.size ? `?${query}` : ""}`), robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const q = searchQuery(params.q);
  const countries = searchCountries(q);
  const rankings = searchRankings(q);
  const entries = searchEntries(q);
  const pageSize = 48;
  const pageCount = Math.max(1, Math.ceil(rankings.length / pageSize));
  const page = pageNumber(params.page, pageCount);
  const visibleRankings = rankings.slice((page - 1) * pageSize, page * pageSize);
  // Rankings that answer the query by meaning (src/lib/semantic-search.ts), minus those already matched by name.
  const direct = new Set(rankings.map((r) => r.id));
  const related = q ? semanticSearch(q, allRankings().filter((r) => !r.scope)).filter((h) => !direct.has(h.ranking.id)).slice(0, 6) : [];
  const count = countries.length + rankings.length + entries.length + related.length;
  return (
    <>
      <div className="page-head">
        <div className="crumbs"><Link href="/">Home</Link> / Search</div>
        <h1>{q ? `Results for “${q}”` : "Search"}</h1>
        {q && <p role="status" aria-live="polite">{countries.length} countries · {rankings.length} rankings · {entries.length} entries found{related.length > 0 ? ` · ${related.length} related by meaning` : ""}.</p>}
      </div>
      <SearchForm query={q} id="results-search" />
      {countries.length > 0 && (
        <section>
          <h2 className="section">Countries</h2>
          <div className="cards">
            {countries.map((c) => (
              <Link className="card" key={c.code} href={`/country/${c.code}`} prefetch={false}>
                <h3>{c.flag} {c.name}</h3>
                <span className="more">{c.worldCount} world rankings · {c.regionalCount} regional rankings →</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {rankings.length > 0 && (
        <section>
          <h2 className="section">Rankings</h2>
          {pageCount > 1 && <p className="muted">Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, rankings.length)} of {rankings.length} rankings.</p>}
          <div className="cards ranking-rows">{toRankingCards(visibleRankings).map((c) => <RankingCard key={c.id} ranking={c} />)}</div>
          {pageCount > 1 && <nav className="search-pagination" aria-label="Ranking results pages">
            {page > 1 && <Link href={`/search?q=${encodeURIComponent(q)}&page=${page - 1}`}>← Previous</Link>}
            <span>Page {page} of {pageCount}</span>
            {page < pageCount && <Link href={`/search?q=${encodeURIComponent(q)}&page=${page + 1}`}>Next →</Link>}
          </nav>}
        </section>
      )}
      {related.length > 0 && (
        <section aria-labelledby="related-by-meaning">
          <h2 className="section" id="related-by-meaning">Related by meaning</h2>
          <p className="muted">Rankings about the same subject, even where the words differ. Each card says why it matched.</p>
          <div className="cards ranking-rows">{toRankingCards(related.map((h) => h.ranking)).map((c, i) => <div key={c.id} className="semantic-hit"><RankingCard ranking={c} /><p className="semantic-why">{related[i].reason}</p></div>)}</div>
        </section>
      )}
      {entries.length > 0 && (
        <section>
          <h2 className="section">Matching entries</h2>
          {entries.length > 100 && <p className="muted">Showing the first 100 of {entries.length} entries. Refine your search to narrow the results.</p>}
          <div className="cards">
            {entries.slice(0, 100).map(({ ranking: r, entry: e }) => (
              <div className="ranking-card-shell" key={`${r.id}-${e.name}`}><Link className="card" href={`/ranking/${r.id}`} prefetch={false}>
                <span className="tag">{r.title}</span>
                <h3>{e.flag} {e.name}</h3>
                <FreshnessBadge year={r.year} editionYear={r.editionYear} />
                {e.detail && <p>{e.detail}</p>}
                <span className="more">#{e.rank} · {formatValue(r, e.value)} →</span>
              </Link><CopyRankingLink id={r.id} title={r.title} /></div>
            ))}
          </div>
        </section>
      )}
      {count === 0 && <div className="empty">{q ? "Nothing found. Try Japan, GDP or MIT." : "Enter a country, ranking or entry name to search."}</div>}
    </>
  );
}
