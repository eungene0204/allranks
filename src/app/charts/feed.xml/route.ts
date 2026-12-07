import { publishedCharts } from "@/lib/charts";
import { columnDate } from "@/lib/columns";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const xml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

// Feed for automated social posting (Buffer, IFTTT, Zapier…): each item carries a ready-made caption and the 4:5 card.
export function GET() {
  const items = publishedCharts().slice(0, 30).map((c) => {
    const image = SITE_URL + c.card("portrait");
    const caption = `${c.headline}\n\n${c.ranking.title} (${c.ranking.asOf ?? c.ranking.year}). Source: ${c.ranking.source.name}.\n${c.url}`;
    return `    <item>
      <title>${xml(c.headline)}</title>
      <link>${xml(c.url)}</link>
      <guid isPermaLink="false">${xml(`${SITE_URL}/charts#${c.date}`)}</guid>
      <description>${xml(caption)}</description>
      <category>${xml(c.pillarName)}</category>
      <enclosure url="${xml(image)}" type="image/png" length="0" />
      <pubDate>${columnDate(c.date).toUTCString()}</pubDate>
    </item>`;
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>AllRanks — Daily Chart</title>
    <link>${SITE_URL}/charts</link>
    <description>One automatically selected, sourced ranking chart per day.</description>
    <language>en</language>
    <atom:link href="${SITE_URL}/charts/feed.xml" rel="self" type="application/rss+xml" />
${items.join("\n")}
  </channel>
</rss>\n`;
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
}
