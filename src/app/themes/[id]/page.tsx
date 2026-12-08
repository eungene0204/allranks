import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";
import ShareFollow from "@/components/ShareFollow";
import { getReadingGuide } from "@/lib/reading-guides";
import { canonicalUrl, pageMetadata, pageSchema } from "@/lib/seo";
import { publishedThemes, themeContent } from "@/lib/theme-content";
import { getTheme } from "@/lib/themes";

export const dynamicParams = false;
export function generateStaticParams() { return publishedThemes().map(({ id }) => ({ id })); }
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const theme = getTheme((await params).id);
  if (!theme) notFound();
  return pageMetadata(theme.title, theme.dek, `/themes/${theme.id}`);
}

export default async function ThemePage({ params }: Props) {
  const theme = getTheme((await params).id);
  if (!theme) notFound();
  const path = `/themes/${theme.id}`;
  const { items, recurring, periods } = themeContent(theme);
  const guides = theme.guideIds.map(getReadingGuide).filter((g) => g !== undefined);
  const page = pageSchema(path, theme.title, "CollectionPage");
  return <>
    <JsonLd data={{ "@context": "https://schema.org", ...page,
      hasPart: items.map(({ ranking }) => ({ "@type": "WebPage", name: ranking.title, url: canonicalUrl(`/ranking/${ranking.id}`) })) }} />
    <div className="page-head">
      <Breadcrumbs items={[{ name: "Themes", path: "/themes" }, { name: theme.title, path }]} />
      <h1><span aria-hidden="true">{theme.icon}</span> {theme.title}</h1>
      <p>{theme.dek}</p>
    </div>
    <div className="theme-intro prose">{theme.intro.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}
      <p className="muted">Reference periods in this theme: {periods.join(", ")}. Compare rankings with care when their periods differ.</p>
    </div>
    <ol className="theme-rankings">{items.map(({ ranking: r, headline, leaders }, i) => <li key={r.id}>
      <span className="theme-step" aria-hidden="true">{i + 1}</span>
      <div>
        <h2><Link href={`/ranking/${r.id}`}>{r.icon} {r.title}</Link></h2>
        <p className="theme-headline">{headline !== r.title ? headline : r.desc}</p>
        <p className="theme-leaders">{leaders.map((l) => <span key={l.name}>{l.flag} {l.name} <b>{l.formatted}</b></span>)}</p>
        <p className="muted">{r.unit} · {r.asOf ?? r.year} · {r.items.length} entries · {r.source.name}</p>
      </div>
    </li>)}</ol>
    {recurring.length > 0 && <section className="theme-recurring" aria-labelledby="recurring-title">
      <h2 id="recurring-title">Names that keep coming up</h2>
      <p>Countries in the first ten of at least two country tables above. “First ten” follows each table’s own order, so it can mean the highest unemployment as well as the most computing power.</p>
      <ul>{recurring.map((x) => <li key={x.code}>
        <Link href={`/country/${x.code}`}><b>{x.flag} {x.name}</b></Link> <span className="muted">in {x.lists.length} lists:</span>{" "}
        {x.lists.map((l, i) => <span key={l.id}>{i ? ", " : ""}<Link href={`/ranking/${l.id}`}>{l.title}</Link> #{l.rank}</span>)}
      </li>)}</ul>
    </section>}
    {guides.length > 0 && <section className="theme-guides" aria-labelledby="theme-guides-title">
      <h2 id="theme-guides-title">Before you compare</h2>
      <ul>{guides.map((g) => <li key={g.id}><Link href={`/guides/${g.id}`}>{g.title}</Link> — {g.question}</li>)}</ul>
    </section>}
    <ShareFollow path={path} title={theme.title} />
    <p className="source"><Link href="/themes">All themes →</Link></p>
  </>;
}
