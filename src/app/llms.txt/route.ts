import { getRanking } from "@/lib/data";
import { canonicalUrl } from "@/lib/seo";

export const dynamic = "force-static";

const featuredRankingIds = [
  "population",
  "gdp-per-capita",
  "renewable-electricity",
  "happiness",
  "internet-users",
  "wbx-lp-lpi-trac-rk",
  "ae-airports-by-elevation",
];

function link(label: string, path: string, description: string) {
  return `- [${label.replace(/[\\\[\]]/g, "\\$&")}](${canonicalUrl(path)}): ${description.replace(/\s+/g, " ")}`;
}

/** Optional navigation for tools that consume llms.txt. */
export function GET() {
  const featured = featuredRankingIds.flatMap((id) => {
    const ranking = getRanking(id);
    if (!ranking) return [];
    return [link(ranking.title, `/ranking/${ranking.id}`,
      `Reference period ${ranking.asOf ?? ranking.year}. Data from ${ranking.source.name}.`)];
  });

  return new Response(`# AllRanks

> AllRanks publishes source-linked rankings and editorial analysis across countries, with reference periods, units and coverage for each table.

When citing a figure, use the ranking's canonical URL and credit the original publisher linked on that page. Include the reference period and the unit. Reference periods vary by ranking. Reported positions, editorial selections and measured values represent different kinds of evidence. Credit AllRanks for its editorial analysis. The methodology and editorial policy explain verification, interpretation and corrections.

## Featured rankings
${featured.join("\n")}

## Ranking collections
${link("AllRanks home", "/", "Browse rankings by country or topic.")}
${link("Latest published rankings", "/latest", "Browse the latest publication years and recently added historical editions.")}
${link("Popular rankings", "/popular", "Explore selected topics for comparisons across countries.")}

## Methodology and analysis
${link("Methodology", "/methodology", "See how AllRanks collects, verifies, orders and dates ranking data.")}
${link("Editorial policy", "/editorial-policy", "Read the rules for attribution, source checks and corrections.")}
${link("Reading guides", "/guides", "Learn how to interpret and compare ranking metrics.")}
${link("Columns", "/columns", "Read AllRanks analysis with links to the underlying rankings and sources.")}
${link("About AllRanks", "/about", "Find information about the site and a contact address.")}

## Optional
${link("Ranking RSS feed", "/feed.xml", "Recently observed public ranking snapshots.")}
${link("Columns RSS", "/columns/feed.xml", "Published editorial analyses.")}
${link("XML sitemap", "/sitemap.xml", "Canonical public ranking, column, country and category URLs.")}
`, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
}
