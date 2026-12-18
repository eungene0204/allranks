import Link from "next/link";
import ShareFollow from "@/components/ShareFollow";
import { notFound } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import Breadcrumbs from "@/components/Breadcrumbs";
import { columnPoster } from "@/lib/column-poster";
import { columnDateLabel, columnPath, getColumn, publishedColumns } from "@/lib/columns";
import { getRanking } from "@/lib/data";
import { publishedThemes } from "@/lib/theme-content";
import { pageMetadata, pageSchema } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return publishedColumns().map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: Props) {
  const column = getColumn((await params).id);
  if (!column) notFound();
  const page = pageMetadata(column.title, column.summary, columnPath(column.id));
  return {
    ...page,
    alternates: { ...page.alternates, types: { "application/rss+xml": `${SITE_URL}/columns/feed.xml` } },
    openGraph: { ...page.openGraph, type: "article" as const, publishedTime: column.publishedOn },
  };
}

export default async function ColumnPage({ params }: Props) {
  const column = getColumn((await params).id);
  if (!column) notFound();
  const path = columnPath(column.id);
  const page = pageSchema(path, column.title);
  const articleId = `${page.url}#article`;
  const rankings = column.rankingIds.map(getRanking).filter((ranking) => ranking !== undefined);
  const poster = columnPoster(column);
  const themes = publishedThemes().filter(t=>t.rankingIds.some(id=>column.rankingIds.includes(id)));
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [
        { ...page, mainEntity: { "@id": articleId } },
        { "@type": "Article", "@id": articleId, headline: column.title, description: column.summary,
          datePublished: column.publishedOn, inLanguage: page.inLanguage,
          author: page.publisher, publisher: page.publisher, citation: column.sources.map(({ url }) => url),
          mainEntityOfPage: { "@id": page["@id"] } },
      ] }} />
      <article className="reading-article">
        <header className="page-head">
          <Breadcrumbs items={[{ name: "Columns", path: "/columns" }, { name: column.title, path }]} />
          <h1>{column.title}</h1>
          <p className="editorial-byline">AllRanks assistant · <time dateTime={column.publishedOn}>{columnDateLabel(column.publishedOn)}</time></p>
        </header>
        {poster && <figure className="column-poster">
          <Link href={`/ranking/${poster.ranking.id}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- infographic PNG drawn per ranking, CDN-cached */}
            <img src={poster.src} alt={poster.alt} width={960} height={576} fetchPriority="high" decoding="async" />
          </Link>
        </figure>}
        <div className="prose">
          <p className="guide-answer">{column.summary}</p>
          {column.table && (
            <div className="column-table-scroll" tabIndex={0} role="region" aria-label={column.table.caption}>
              <table className="column-table">
                <caption>{column.table.caption}</caption>
                <thead><tr>{column.table.headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
                <tbody>
                  {column.table.rows.map(([label, ...cells]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {cells.map((cell, index) => <td key={column.table?.headers[index + 1]}>{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {column.sections.map(({ title, paragraphs }) => (
            <section key={title}>
              <h2>{title}</h2>
              {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ))}
          <h2>Explore the rankings</h2>
          <ul>{rankings.map(({ id, title }) => <li key={id}><Link href={`/ranking/${id}`}>{title}</Link></li>)}</ul>
          {themes.length > 0 && <section><h2>Related themes</h2><ul>{themes.map(t=><li key={t.id}><Link href={`/themes/${t.id}`} prefetch={false}>{t.title}</Link></li>)}</ul></section>}
          <h2>Sources and verification</h2>
          <p>Data edition · {column.edition}</p>
          <p>{column.sourceReview}</p>
          <ul>{column.sources.map(({ title, url }) => <li key={url}><a href={url}>{title}</a></li>)}</ul>
          <p><Link href="/editorial-policy">Editorial process and corrections</Link></p>
        </div>
      </article>
      <ShareFollow path={path} title={column.title} />
    </>
  );
}
