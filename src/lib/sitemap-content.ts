import "server-only";
import { CATEGORIES } from "./categories";
import { allRankings, countryCodes } from "./data";
import { columnPath, publishedColumns } from "./columns";
import { READING_GUIDES } from "./reading-guides";
import { publishedThemes } from "./theme-content";
import { directoryTopics, topicPath } from "./directory";
import { canonicalUrl } from "./seo";
import { rankingLastModified } from "./content-version";

type Entry = { url: string; lastModified?: string };
export function sitemapGroups(): Record<string, Entry[]> {
  const fixed = ["/", "/popular", "/latest", "/about", "/methodology", "/privacy", "/editorial-policy", "/guides", "/themes", "/columns", "/charts", "/directory", "/directory/countries"];
  const groups: Record<string, Entry[]> = {
    pages: [...fixed, ...READING_GUIDES.map(g => `/guides/${g.id}`)].map(path => ({url:canonicalUrl(path)})),
    columns: publishedColumns().map(c => ({url:canonicalUrl(columnPath(c.id)),lastModified:c.publishedOn})),
    themes: publishedThemes().map(t => ({url:canonicalUrl(`/themes/${t.id}`)})),
    categories: [...CATEGORIES.map(c => `/category/${c.id}`), ...directoryTopics().map(topicPath)].map(path=>({url:canonicalUrl(path)})),
    countries: countryCodes().map(code => ({url:canonicalUrl(`/country/${code}`)})),
  };
  const rankings = allRankings();
  for (const category of CATEGORIES) groups[`rankings-${category.id}`] = rankings.filter(r=>r.category===category.id).map(r=>({
    url:canonicalUrl(`/ranking/${r.id}`),lastModified:rankingLastModified(r.id),
  }));
  return groups;
}
const escape = (s: string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");
const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
const namespace = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
export const sitemapIndexXml = (ids: string[]) => `${declaration}<sitemapindex ${namespace}>${ids.map(id=>`<sitemap><loc>${escape(canonicalUrl(`/sitemaps/${id}.xml`))}</loc></sitemap>`).join("")}</sitemapindex>`;
export const sitemapXml = (entries: Entry[]) => `${declaration}<urlset ${namespace}>${entries.map(({url,lastModified})=>`<url><loc>${escape(url)}</loc>${lastModified ? `<lastmod>${escape(lastModified)}</lastmod>` : ""}</url>`).join("")}</urlset>`;
export const xmlResponse = (body: string) => new Response(body,{headers:{"Content-Type":"application/xml; charset=utf-8"}});
