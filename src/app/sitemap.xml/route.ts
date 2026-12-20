import { sitemapGroups, sitemapXml, xmlResponse } from "@/lib/sitemap-content";
export const dynamic = "force-static";
export function GET() { return xmlResponse(sitemapXml(Object.values(sitemapGroups()).flat())); }
