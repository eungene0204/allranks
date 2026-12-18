import { publishedColumns, columnPath } from "@/lib/columns";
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
import { FigureMark } from "@/components/FigureMark";
import StoryMetrics from "@/components/StoryMetrics";
import ThemeLeaderFlip from "@/components/ThemeLeaderFlip";
import ThemeRankMatrix from "@/components/ThemeRankMatrix";
import { matrixNotes, themeScrollSteps } from "@/lib/theme-scrolly";
import { themeStory } from "@/lib/theme-stories";
import { countryInfo } from "@/lib/data";
import { ScatterPlot } from "@/components/viz/Scatter";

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
  const { items, recurring, periods, findings, relations, sources, flip, matrix, scatters } = themeContent(theme);
  const plotted = new Set(scatters.map((x) => x.relation));
  const textRelations = relations.filter((x) => !plotted.has(x));
  const guides = theme.guideIds.map(getReadingGuide).filter((g) => g !== undefined);
  // The theme's own story keeps the first-ten counts as notes under the table; when a claim of it no longer holds, the generic
  // steps go through them instead.
  const story = matrix && themeStory(theme.id, matrix, (c) => countryInfo(c)?.name);
  const page = pageSchema(path, theme.title, "CollectionPage");
  return <>
    <JsonLd data={{ "@context": "https://schema.org", ...page,
      hasPart: items.map(({ ranking }) => ({ "@type": "WebPage", name: ranking.title, url: canonicalUrl(`/ranking/${ranking.id}`) })) }} />
    <StoryMetrics kind="theme" id={theme.id} />
    <div className="page-head">
      <Breadcrumbs items={[{ name: "Themes", path: "/themes" }, { name: theme.title, path }]} />
      <h1><span aria-hidden="true">{theme.icon}</span> {theme.title}</h1>
      <p>{theme.dek}</p>
    </div>
    <nav className="story-nav" aria-label="In this report">
      <a href="#question">Question</a>{flip && <a href="#flip">Two leaders</a>}{matrix && <a href="#matrix">Across chapters</a>}{relations.length > 0 && <a href="#relations">Read together</a>}<a href="#findings">Key findings</a><a href="#chapters">Chapters</a><a href="#limits">Sources & limits</a>
    </nav>
    <section className="theme-question" id="question" aria-labelledby="theme-question-title">
      <p className="section-eyebrow" id="theme-question-title">The question</p>
      {/* The front page's question, word for word, with the story's conclusion under it: whoever followed it finds its answer first. */}
      <p className="theme-question-text">{(story && theme.hook) || theme.question}</p>
      {story && <p className="theme-answer"><b>Short answer:</b> {story.steps[story.steps.length - 1].title}. <a href="#matrix">See how, in {story.steps.length} steps ↓</a></p>}
    </section>
    <div className="theme-intro prose">{story && theme.hook && <p><b>Also in this report:</b> {theme.question}</p>}{theme.intro.map((p) => <p key={p.slice(0, 24)}>{p}</p>)}</div>
    {flip && <ThemeLeaderFlip flip={flip} />}
    {matrix && <ThemeRankMatrix id={theme.id} matrix={story?.matrix ?? matrix} steps={story?.steps ?? themeScrollSteps(matrix, flip)} notes={story && matrixNotes(matrix)} added={story?.added} />}
    {relations.length > 0 && <section className="theme-relations" id="relations" aria-labelledby="theme-relations-title">
      <h2 id="theme-relations-title">Read together</h2>
      <p className="muted">Associations between chapters of this theme, computed on the countries both tables share. They describe how the lists line up, not why.</p>
      {scatters.map(({ relation: x, breaker }) => <div key={`${x.a.id}-${x.b.id}`} className="theme-scatter">
        <h3>{x.text}</h3>
        <ScatterPlot x={x.a} y={x.b} highlight={breaker?.focus ?? []} caption={breaker ? `${breaker.text}.` : undefined} />
      </div>)}
      {textRelations.length > 0 && <ul>{textRelations.map((x) => <li key={`${x.kind}-${x.a.id}-${x.b.id}`}>{x.text}. <span className="muted">{x.a.short ?? x.a.title} ({x.periods[0]}) · {x.b.short ?? x.b.title} ({x.periods[1]})</span></li>)}</ul>}
    </section>}
    {findings.length > 0 && <section className="theme-findings" id="findings" aria-labelledby="theme-findings-title">
      <h2 id="theme-findings-title">Key findings</h2>
      <ol>{findings.map(({ ranking: r, insight }) => <li key={r.id}>
        {insight.figure && <FigureMark className="theme-finding-figure" figure={insight.figure} />}
        <span>{insight.text}. <Link className="muted" href={`/ranking/${r.id}`}>{r.short ?? r.title}, {r.asOf ?? r.year} →</Link></span>
      </li>)}</ol>
    </section>}
    <h2 className="theme-chapters-title" id="chapters">Chapters</h2>
    {/* Chapters are the sources of the charts above: one line each, the conclusion and a link to the full ranking. */}
    <ol className="theme-chapters">{items.map(({ ranking: r, headline }) => <li key={r.id}>
      <Link href={`/ranking/${r.id}`} data-track="next_story" data-relation="THEME_CHAPTER">{r.title}</Link>
      <span className="theme-chapter-line">{headline !== r.title ? headline : r.desc}</span>
      <span className="muted">{r.asOf ?? r.year} · {r.items.length} entries · {r.source.name}</span>
    </li>)}</ol>
    {!matrix && recurring.length > 0 && <section className="theme-recurring" aria-labelledby="recurring-title">
      <h2 id="recurring-title">Names that keep coming up</h2>
      <p>Countries in the first ten of at least two country tables above. “First ten” follows each table’s own order, so it can mean the highest unemployment as well as the most computing power.</p>
      <ul>{recurring.map((x) => <li key={x.code}>
        <Link href={`/country/${x.code}`}><b>{x.flag} {x.name}</b></Link> <span className="muted">in {x.lists.length} lists:</span>{" "}
        {x.lists.map((l, i) => <span key={l.id}>{i ? ", " : ""}<Link href={`/ranking/${l.id}`}>{l.title}</Link> #{l.rank}</span>)}
      </li>)}</ul>
    </section>}
    <span data-story-end aria-hidden="true" />
    <section className="theme-limits" id="limits" aria-labelledby="theme-limits-title">
      <h2 id="theme-limits-title">Sources & limits</h2>
      <p>Reference periods: {periods.join(", ")}. Where periods differ, the chapters describe different moments and are compared with care.</p>
      <p>Each chapter keeps its own source’s definitions and country coverage; a country missing from one table may simply not be reported there. Associations above are rank correlations on shared countries and say nothing about cause.</p>
      <ul className="theme-sources">{sources.map((x) => <li key={x.name}>{x.url ? <a href={x.url} rel="noopener">{x.name}</a> : x.name}</li>)}</ul>
    </section>
    {guides.length > 0 && <section className="theme-guides" aria-labelledby="theme-guides-title">
      <h2 id="theme-guides-title">Before you compare</h2>
      <ul>{guides.map((g) => <li key={g.id}><Link href={`/guides/${g.id}`}>{g.title}</Link> — {g.question}</li>)}</ul>
    </section>}
    {(() => { const columns = publishedColumns().filter(c=>c.rankingIds.some(id=>theme.rankingIds.includes(id))); return columns.length > 0 && <section className="theme-guides"><h2>Related columns</h2><ul>{columns.map(c=><li key={c.id}><Link href={columnPath(c.id)} prefetch={false}>{c.title}</Link></li>)}</ul></section>; })()}
    <ShareFollow path={path} title={theme.title} />
    <p className="source"><Link href="/themes">All themes →</Link></p>
  </>;
}
