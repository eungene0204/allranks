import { sitemapGroups, sitemapXml, xmlResponse } from "@/lib/sitemap-content";
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(sitemapGroups()).map(id=>({file:`${id}.xml`})); }
export async function GET(_request: Request, {params}: {params: Promise<{file:string}>}) {
  const {file} = await params;
  const groups = sitemapGroups();
  const id = file.endsWith(".xml") ? file.slice(0,-4) : "";
  const entries = Object.hasOwn(groups,id) ? groups[id] : undefined;
  return entries ? xmlResponse(sitemapXml(entries)) : new Response("Not found",{status:404});
}
