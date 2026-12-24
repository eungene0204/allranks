import { isIndexable } from "../src/lib/index-policy.ts";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { HOME_TITLE } from "../src/lib/site.ts";

// Assert intent, not copy: expected strings come from the same constants and data files the site renders from,
// so changing a headline or refreshing data cannot fail this check while the page is still correct.
const loadRanking = (id: string): Ranking => JSON.parse(readFileSync(`data/rankings/${id}.json`, "utf8"));
const period = (r: Ranking) => String(r.asOf ?? r.year);
const leaders = (r: Ranking) => {
  const sorted = [...r.items].sort((a, b) => (r.order === "asc" ? a.value - b.value : b.value - a.value) || a.name.localeCompare(b.name));
  return sorted.filter((item) => item.value === sorted[0].value);
};
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Check actual responses with JavaScript disabled: only received HTML is inspected.
const base = (process.argv[2] || "http://localhost:3200").replace(/\/$/, "");
const canonicalBase = (process.env.NEXT_PUBLIC_SITE_URL || "https://allranks.world").replace(/\/+$/, "");
const results: { path: string; status: number; bytes: number; milliseconds: number; userAgent?: string }[] = [];
const noindexPaths = new Set(readdirSync("data/rankings").filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(`data/rankings/${f}`, "utf8")) as Ranking)
  .filter((r) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true) && !isIndexable(r))
  .map((r) => `/ranking/${r.id}`));
async function get(path: string, status = 200, userAgent?: string) {
  const start = performance.now();
  const response = await fetch(`${base}${path}`, {
    redirect: "manual", signal: AbortSignal.timeout(60000),
    headers: userAgent ? { "User-Agent": userAgent } : undefined,
  });
  const html = await response.text();
  results.push({ path, status: response.status, bytes: Buffer.byteLength(html), milliseconds: Math.round(performance.now() - start), userAgent });
  const request = userAgent ? `${path} (${userAgent})` : path;
  assert.equal(response.status, status, request);
  if (status === 200) assert(!/noindex/i.test(response.headers.get("x-robots-tag") || ""), `${request}: header noindex`);
  if (path === "/llms.txt") assert.match(response.headers.get("content-type") ?? "", /^text\/plain\b/i, request);
  return html;
}
function canonical(html: string, path: string) {
  const head = html.split("</head>", 1)[0];
  const matches = [...head.matchAll(/<link rel="canonical" href="([^"]+)"/g)];
  assert.equal(matches.length, 1, `${path}: one head canonical`);
  const actual = matches[0][1].replace(/&amp;/g, "&");
  assert.equal(new URL(actual).href, new URL(`${canonicalBase}${path}`).href, `${path}: canonical`);
  assert.match(head, /<title>[^<]+<\/title>/, path);
  assert.match(head, /<meta name="description" content="[^"]+"/, path);
  assert.match(head, /<meta property="og:title" content="[^"]+"/, path);
  assert.match(head, /<meta name="twitter:card" content="summary_large_image"/, path);
  assert(/<html\b[^>]*\slang="en"/.test(html), `${path}: English document language`);
  const body = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  assert.equal([...body.matchAll(/<h1[\s>]/g)].length, 1, `${path}: one H1`);
  if (!path.startsWith("/search")) assert(head.includes(`<meta name="robots" content="${noindexPaths.has(path) ? "noindex, follow" : "index, follow"}"`), `${path}: robots meta`);
}
function structured(html: string, type: string) {
  const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  const node = data.flatMap((entry) => entry["@graph"] ?? [entry]).find((entry) => entry["@type"] === type);
  assert(node, `Missing ${type}`);
  return node;
}
function rankingAnswer(html: string) {
  // The summary answer opens the explainer under Key Takeaways (src/components/RankingNarrative.tsx).
  const answer = html.match(/<div class="[^"]*\branking-explainer\b[^"]*">\s*<p>(.*?)<\/p>/s)?.[1];
  assert(answer, "Ranking answer appears in the initial HTML");
  return answer;
}
const home = await get("/"); canonical(home, "/"); structured(home, "Organization"); structured(home, "WebSite");
const homeTitle = home.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
assert.equal(homeTitle, escapeHtml(HOME_TITLE), "Home title matches HOME_TITLE");
assert.equal(homeTitle.split("AllRanks").length - 1, 1, "Home title includes the brand once");
assert(home.includes('href="#main-content"'));
assert(new Set([...home.matchAll(/href="\/country\/([A-Z]{2})"/g)].map((m) => m[1])).size >= 150, "Home links to country pages");
assert(home.includes('property="og:image"'), "Home OG image");
assert(home.includes('type="application/rss+xml"'), "RSS discovery link");
const feedResponse = await fetch(`${base}/feed.xml`, { signal: AbortSignal.timeout(60000) });
assert.equal(feedResponse.status, 200);
assert(feedResponse.headers.get("content-type")?.startsWith("application/rss+xml"));
const feed = await feedResponse.text();
assert(feed.includes('<rss version="2.0"'));
const feedItems = [...feed.matchAll(/<item>[\s\S]*?<\/item>/g)].map((m) => m[0]);
const columnFeedItems = feedItems.filter((item) => item.includes("<category>Columns</category>")).length;
assert(feedItems.length - columnFeedItems > 0 && feedItems.length - columnFeedItems <= 50, "1–50 recent public snapshots");
assert(columnFeedItems <= 20, "At most 20 column items");
assert(!feed.includes("Invalid Date"));
const robots = await get("/robots.txt"); assert(!robots.includes("Disallow: /search"));
assert.match(robots, /^User-agent:[ \t]*\*\r?\nAllow:[ \t]*\/[ \t]*\r?$/im);
assert(robots.includes(`Sitemap: ${canonicalBase}/sitemap.xml`));
const llms = await get("/llms.txt");
assert.match(llms, /^# AllRanks\n\n> /);
assert(llms.includes("credit the original publisher") && llms.includes(`${canonicalBase}/editorial-policy`));
assert.match(llms, /^## Optional$/m);
const search = await get("/search?q=india"); canonical(search, "/search?q=india");
assert(search.includes('content="noindex, follow"'), "Internal search excluded from indexing");
assert(search.includes("Search: india"), "Query-specific title");
const source = loadRanking("wbx-lp-lpi-trac-rk");
const ranking = await get(`/ranking/${source.id}`); canonical(ranking, `/ranking/${source.id}`);
// A ranking with no curated poster still serves an infographic for X and direct downloads.
const socialRanking = "/ranking/toilet-paper";
const socialPage = await get(socialRanking, 200, "Twitterbot/1.0");
const socialHead = socialPage.split("</head>", 1)[0];
const twitterImage = socialHead.match(/<meta name="twitter:image" content="([^"]+)"/)?.[1];
const ogImage = socialHead.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
assert(twitterImage && ogImage, "X and Open Graph poster URLs appear in the head");
assert.equal(twitterImage, ogImage);
const imageUrl = new URL(twitterImage.replace(/&amp;/g, "&"));
assert.equal(imageUrl.pathname, `${socialRanking}/poster`);
assert.equal(imageUrl.searchParams.get("f"), "og");
assert(imageUrl.searchParams.get("v"), "Versioned social poster");
const sharedPage = await get(`${socialRanking}?p=${imageUrl.searchParams.get("v")}`, 200, "Twitterbot/1.0");
canonical(sharedPage, socialRanking);
assert(sharedPage.split("</head>", 1)[0].includes(`name="twitter:image" content="${twitterImage}"`), "Shared URL advertises the same poster");
for (const [path, width, height] of [
  [imageUrl.pathname + imageUrl.search, 1200, 630],
  [`${socialRanking}/poster`, 1200, 720],
  [`${socialRanking}/poster?f=tall`, 1080, 1350],
] as const) {
  const response = await fetch(`${base}${path}`, { headers: { "User-Agent": "Twitterbot/1.0" }, signal: AbortSignal.timeout(60000) });
  assert.equal(response.status, 200, path);
  assert.equal(response.headers.get("content-type"), "image/png", path);
  const png = Buffer.from(await response.arrayBuffer());
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", path);
  assert.equal(png.readUInt32BE(16), width, path);
  assert.equal(png.readUInt32BE(20), height, path);
}
const answer = rankingAnswer(ranking);
// Each answer names its period and its leader (or, for yes/no codes, the observation count), whatever the data says today.
function checkAnswer(r: Ranking, text: string) {
  assert(text.includes(`(${period(r)})`), `${r.id}: answer names the period`);
  if (r.items.every((item) => item.value === 0 || item.value === 1)) {
    assert(text.includes(`${r.items.length} observations`), `${r.id}: binary answer counts observations`);
    return;
  }
  const top = leaders(r);
  assert(top.some((item) => text.includes(escapeHtml(item.name))), `${r.id}: answer names the leader`);
  if (top.length > 1) assert(/\btie(?:s)? for\b|shares/.test(text), `${r.id}: answer marks the tie`);
}
checkAnswer(source, answer);
assert(answer.includes(`href="${source.source.url}"`), "The answer links to the original source");
// A plain leader, a tie at the top and a yes/no code list exercise the three answer shapes.
for (const id of ["population", "wbx-gfdd-ai-05", "wbx-fb-fcp-breg-eb-ar"]) {
  checkAnswer(loadRanking(id), rankingAnswer(await get(`/ranking/${id}`)));
}
for (const bot of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "ChatGPT-User", "Claude-User", "Perplexity-User"]) {
  const botRanking = await get(`/ranking/${source.id}`, 200, bot);
  canonical(botRanking, `/ranking/${source.id}`);
  assert.equal(rankingAnswer(botRanking), answer, bot);
  assert.equal(await get("/llms.txt", 200, bot), llms, bot);
}
const dataset = structured(ranking, "Dataset");
assert.equal(dataset.license, "https://creativecommons.org/licenses/by/4.0/");
assert.equal(dataset.citation, source.source.url);
assert.equal(dataset.creator["@id"], structured(home, "Organization")["@id"]);
assert(dataset.description.length >= 50);
assert.equal(dataset.variableMeasured.unitText, source.unit);
assert.equal(dataset.mainEntityOfPage["@id"], structured(ranking, "WebPage")["@id"]);
assert.equal(dataset.dateModified, undefined, "Fetch time is not a publication modification");
structured(ranking, "BreadcrumbList");
assert.match(ranking, /<nav class="crumbs" aria-label="Breadcrumb"/);
assert.match(ranking, /<a[^>]*\/card\?[^>]*rel="nofollow"[^>]*download=/);
const downloaded = await fetch(`${base}/ranking/${source.id}/card?format=wide&download=1`, {signal:AbortSignal.timeout(60000)});
assert.equal(downloaded.status,200);
assert.equal(downloaded.headers.get("x-robots-tag"),"noindex");
assert.match(downloaded.headers.get("content-disposition") ?? "", /^attachment/);
await downloaded.body?.cancel();
assert(ranking.includes(`<time dateTime="${source.updatedAt}"`));
assert(/<circle[^>]*><title>[^<]+: paired-sample positions [^<]+<\/title><\/circle>/.test(ranking), "Scatter plot points have a text title in initial HTML");
assert.equal(structured(ranking, "Article").author["@id"], structured(home, "Organization")["@id"]);
const table = ranking.match(/<table class="table ranking-data-table">(.*?)<\/table>/s)?.[1] || "";
assert.equal([...table.matchAll(/<tr class="row"/g)].length, source.items.length, "Every ranking row in HTML");
assert(!ranking.includes("times lower") && !ranking.includes("times the value"), "No ordinal ratio comparison");
const desc = ranking.match(/<meta name="description" content="(.*?)"/s)?.[1] || "";
assert(desc.length > 0 && desc.length < 260, "Compact description (including HTML entities)");
for (const id of ["ae-airports-by-elevation", "af-airports-by-elevation"]) {
  const r = loadRanking(id), path = `/ranking/${id}`;
  const html = await get(path);
  canonical(html, path);
  assert(html.includes(`<title>${escapeHtml(r.title)} (${period(r)})`), `${id}: title from the ranking's own title and period`);
  assert(html.includes(`name="description" content="${escapeHtml(r.title)}.`), `${id}: description leads with the title`);
}
for (const path of ["/country/IN", "/country/IN?page=2", "/category/economy", "/category/economy?page=2"]) {
  const html = await get(path); canonical(html, path);
  assert.equal(structured(html, "BreadcrumbList").itemListElement.at(-1).item, `${canonicalBase}${path}`);
  assert(html.includes(path.startsWith("/country") ? "/country/IN?page=" : "/category/economy?page="), "Crawlable pagination");
  if (path.endsWith("?page=2")) assert(/<meta name="description" content="[^"]*page 2 of /.test(html), `${path}: distinct pagination description`);
}
for (const path of ["/about", "/methodology", "/privacy", "/latest", "/popular", "/editorial-policy", "/guides", "/columns"]) canonical(await get(path), path);
structured(await get("/about"), "AboutPage");
const sitemap = await get("/sitemap.xml");
assert(sitemap.includes("<urlset"), "Root sitemap directly lists canonical pages");
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert(locations.length <= 50000 && Buffer.byteLength(sitemap) <= 50 * 1024 * 1024, "Single sitemap protocol limits");
const sitemapPaths = new Set(locations.map((url) => {
  assert.equal(new URL(url).origin, canonicalBase);
  assert(!new URL(url).search && !new URL(url).hash, url);
  return new URL(url).pathname;
}));
assert.equal(sitemapPaths.size, locations.length, "Unique sitemap URLs");
const llmsPaths = [...llms.matchAll(/^- \[.*\]\(([^)]+)\): /gm)].map(([, href]) => {
  const url = new URL(href);
  assert.equal(url.origin, canonicalBase, href);
  assert(!url.search && !url.hash, href);
  assert(sitemapPaths.has(url.pathname) || ["/feed.xml", "/columns/feed.xml", "/sitemap.xml"].includes(url.pathname), href);
  return url.pathname;
});
assert.equal(llmsPaths.length, new Set(llmsPaths).size, "Unique llms.txt URLs");
assert(llmsPaths.some((path) => path.startsWith("/ranking/")), "llms.txt features rankings (each checked against the sitemap above)");
assert(llmsPaths.includes("/ranking/population"));
for (const path of ["/", "/latest", "/columns", "/guides", "/directory", "/directory/countries"]) assert(sitemapPaths.has(path));
assert(!sitemapPaths.has("/search") && ![...sitemapPaths].some((path) => path.startsWith("/api/")));
for (const [, date] of sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
  assert(Number.isFinite(Date.parse(date)) && Date.parse(date) <= Date.now() + 86_400_000, `Sitemap lastmod: ${date}`);
}
assert(sitemap.includes("<lastmod>"));
for (const path of sitemapPaths) {
  if (!/^\/(guides|columns)\//.test(path)) continue;
  const html = await get(path);
  canonical(html, path);
  const article = structured(html, "Article");
  assert.equal(article.mainEntityOfPage["@id"], structured(html, "WebPage")["@id"]);
  assert(article.citation.length > 0);
}
for (const [path, location] of [
  ["/category/economy?page=1", "/category/economy"],
  ["/country/IN?page=1", "/country/IN"],
  ["/country/in?page=1&utm_source=check", "/country/IN?utm_source=check"],
  ["/country/in?page=2", "/country/IN?page=2"],
]) {
  const response = await fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(60000) });
  assert.equal(response.status, 308, path);
  assert.equal(new URL(response.headers.get("location")!, base).href, base + location, path);
  await response.body?.cancel();
  canonical(await get(location), location.split("?utm_source")[0]);
}
for (const path of ["/country/ZZ", "/ranking/seo-check-nonexistent", "/columns/seo-check-nonexistent",
  "/country/IN?page=99999", "/category/economy?page=99999", "/country/IN?page=0", "/category/economy?page=2&page=3"]) {
  await get(path, 404);
}
const api = await fetch(`${base}/api/search-suggestions?q=india`, { signal: AbortSignal.timeout(60000) });
assert.equal(api.status, 200);
assert.equal(api.headers.get("x-robots-tag"), "noindex");
await api.body?.cancel();

// Traverse listing links from the home HTML. Check pagination to the end for
// every category and the first page of every country (including regional links).
const discovered = new Set(["/"]);
const pending: string[] = [];
function discover(html: string) {
  const body = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  for (const [, href] of body.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
    const url = new URL(href.replace(/&amp;/g, "&"), canonicalBase);
    if (url.origin !== canonicalBase) continue;
    if (!/^\/(ranking|country|category|guides|columns)(\/[^/]+)?$/.test(url.pathname) && !sitemapPaths.has(url.pathname)) continue;
    if (url.pathname.startsWith("/ranking/")) assert(sitemapPaths.has(url.pathname) || noindexPaths.has(url.pathname), `Broken or unlisted ranking link: ${href}`);
    const path = /^(?:\/category\/|\/directory\/)/.test(url.pathname) && /^\?page=[1-9]\d*$/.test(url.search) ? url.pathname + url.search : url.pathname;
    if (discovered.has(path)) continue;
    discovered.add(path);
    if (/^\/(category|country|directory)\//.test(path) || ["/directory", "/columns", "/guides", "/latest", "/popular"].includes(path)) pending.push(path);
  }
}
discover(home);
while (pending.length) {
  await Promise.all(pending.splice(0, 8).map(async (path) => {
    const html = await get(path);
    canonical(html, path);
    discover(html);
  }));
}
// Excluded pages (src/lib/index-policy.ts) say noindex and stay out of the sitemap.
assert([...noindexPaths].every((path) => !sitemapPaths.has(path)), "No noindex page in the sitemap");
for (const path of [...noindexPaths].filter((_, i) => i % 200 === 0)) canonical(await get(path), path);
const orphaned = [...sitemapPaths].filter((path) => !discovered.has(path));
assert.equal(orphaned.length, 0, `Sitemap URLs without a link from browsable listings: ${orphaned.slice(0, 20).join(", ")}`);
if (process.env.SEO_CHECK_ALL === "1") {
  const titles = new Map<string, string>();
  const descriptions = new Map<string, string>();
  const pages = [...sitemapPaths];
  while (pages.length) {
    await Promise.all(pages.splice(0, 8).map(async (path) => {
      const html = await get(path);
      canonical(html, path);
      const head = html.split("</head>", 1)[0];
      const title = head.match(/<title>([^<]+)<\/title>/)![1];
      const description = head.match(/<meta name="description" content="([^"]+)"/)![1];
      assert(!titles.has(title), `Duplicate title: ${path} and ${titles.get(title)}`);
      assert(!descriptions.has(description), `Duplicate description: ${path} and ${descriptions.get(description)}`);
      titles.set(title, path);
      descriptions.set(description, path);
    }));
  }
}
const unpublished = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`data/rankings/${f}`, "utf8")) as Ranking).filter((r) => r.source.verified === false || (["manual", "agent"].includes(r.source.kind) && r.source.verified !== true));
for (const r of unpublished) {
  assert(!feed.includes(`${canonicalBase}/ranking/${r.id}</link>`), `Private feed entry: ${r.id}`);
  assert(!llmsPaths.includes(`/ranking/${r.id}`), `Private llms.txt entry: ${r.id}`);
  assert(!sitemap.includes(`/ranking/${r.id}</loc>`), `Private sitemap entry: ${r.id}`);
  await get(`/ranking/${r.id}`, 404);
}
await get("/seo-check-nonexistent", 404);
const image = await fetch(`${base}/share-image`, { signal: AbortSignal.timeout(60000) }); assert.equal(image.status, 200); assert(image.headers.get("content-type")?.startsWith("image/png"));
const report = { base, checkedAt: new Date().toISOString(), sitemapUrls: sitemapPaths.size, orphaned, unpublishedChecked: unpublished.length, results };
console.log(JSON.stringify(report, null, 2));
if (process.argv[3]) writeFileSync(process.argv[3], `${JSON.stringify(report, null, 2)}\n`);
