import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import CollectionPagination from "@/components/CollectionPagination";
import JsonLd from "@/components/JsonLd";
import { categoryTopics, directoryTopics, DIRECTORY_PAGE_SIZE, topicCategory, topicPath } from "@/lib/directory";
import { collectionPage, collectionPath, collectionRedirect, pageMetadata, pageSchema } from "@/lib/seo";
import { publishedColumns, columnPath } from "@/lib/columns";
import { publishedThemes } from "@/lib/theme-content";

type Props = { params: Promise<{ category: string; topic: string }>; searchParams: Promise<Record<string,string|string[]|undefined>> };
export const dynamicParams = false;
export function generateStaticParams() { return directoryTopics().map(t => ({ category: t.category, topic: t.id })); }
async function resolve({params, searchParams}: Props) {
  const {category, topic: id} = await params;
  const topic = categoryTopics(category).find(t => t.id === id);
  if (!topic) notFound();
  const query = await searchParams;
  const pages = Math.ceil(topic.rankings.length / DIRECTORY_PAGE_SIZE);
  const page = collectionPage(query.page, pages);
  if (page === undefined) notFound();
  return {topic, query, page, pages, path: topicPath(topic)};
}
export async function generateMetadata(props: Props) {
  const {topic,page,pages,path} = await resolve(props);
  return pageMetadata(`${topic.name} rankings${page > 1 ? ` — Page ${page}` : ""}`, `${topic.description}${page > 1 ? ` Browse page ${page} of ${pages}.` : ` Browse ${topic.rankings.length} rankings.`}`, collectionPath(path,page));
}
export default async function TopicPage(props: Props) {
  const {topic,query,page,pages,path} = await resolve(props);
  if (query.page === "1") permanentRedirect(collectionRedirect(path,page,query));
  const category = topicCategory(topic);
  const ids = new Set(topic.rankings.map(r => r.id));
  const themes = publishedThemes().filter(t => t.rankingIds.some(id => ids.has(id)));
  const columns = publishedColumns().filter(c => (c.rankingIds ?? []).some(id => ids.has(id)));
  const canonical = collectionPath(path,page);
  return <>
    <JsonLd data={{"@context":"https://schema.org", ...pageSchema(canonical, topic.name, "CollectionPage")}} />
    <div className="page-head"><Breadcrumbs items={[{name:"Directory",path:"/directory"},{name:category.name,path:`/category/${category.id}`},{name:topic.name,path},...(page > 1 ? [{name:`Page ${page}`,path:canonical}] : [])]} />
      <h1>{topic.name} rankings</h1><p>{topic.description}</p><p>{topic.rankings.length} published rankings · Page {page} of {pages}</p>
    </div>
    <CollectionPagination path={path} page={page} pages={pages} label="Subject directory pages" />
    <ul className="directory-list">{topic.rankings.slice((page-1)*DIRECTORY_PAGE_SIZE,page*DIRECTORY_PAGE_SIZE).map(r => <li key={r.id}><Link href={`/ranking/${r.id}`} prefetch={false}>{r.title}</Link><span className="muted">{r.asOf ?? r.year} · {r.unit}</span></li>)}</ul>
    <CollectionPagination path={path} page={page} pages={pages} label="Subject directory pages" />
    {(themes.length > 0 || columns.length > 0) && <section><h2 className="section">Related analysis</h2><ul className="directory-list">{themes.map(t=><li key={t.id}><Link href={`/themes/${t.id}`}>{t.title}</Link></li>)}{columns.slice(0,8).map(c=><li key={c.id}><Link href={columnPath(c.id)}>{c.title}</Link></li>)}</ul></section>}
    <section><h2 className="section">More {category.name.toLowerCase()} subjects</h2><ul className="directory-list">{categoryTopics(category.id).filter(t=>t.id!==topic.id).map(t=><li key={t.id}><Link href={topicPath(t)} prefetch={false}>{t.name}</Link></li>)}<li><Link href={`/category/${category.id}`}>All {category.name.toLowerCase()} rankings</Link></li></ul></section>
  </>;
}
