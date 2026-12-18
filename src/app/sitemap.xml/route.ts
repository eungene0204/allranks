import { sitemapGroups, sitemapIndexXml, xmlResponse } from "@/lib/sitemap-content";
export const dynamic = "force-static";
export function GET() { return xmlResponse(sitemapIndexXml(Object.keys(sitemapGroups()))); }
