import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../src/app/sitemap.xml/route.ts";
import { GET as getChild, generateStaticParams } from "../src/app/sitemaps/[file]/route.ts";
import { allRankings } from "../src/lib/data.ts";
import { isIndexable } from "../src/lib/index-policy.ts";
import { sitemapGroups } from "../src/lib/sitemap-content.ts";

test("root sitemap directly lists every canonical URL from the child sitemaps", async () => {
  const response = GET();
  assert.equal(response.status, 200);
  const xml = await response.text();
  assert.match(xml, /<urlset\b/);
  const entries = (body: string) => [...body.matchAll(/<url>.*?<\/url>/g)].map(match => match[0]);
  const childEntries = (await Promise.all(generateStaticParams().map(async ({ file }) => {
    const child = await getChild(new Request(`https://allranks.world/sitemaps/${file}`), { params: Promise.resolve({ file }) });
    assert.equal(child.status, 200);
    return entries(await child.text());
  }))).flat();
  assert(childEntries.length > 0);
  assert.deepEqual(entries(xml).sort(), childEntries.sort());
  assert.equal(new Set(entries(xml)).size, childEntries.length);
});

test("noindex rankings are left out of the sitemap and indexed ones stay", () => {
  const paths = new Set(Object.values(sitemapGroups()).flat().map((entry) => new URL(entry.url).pathname));
  for (const ranking of allRankings()) assert.equal(paths.has(`/ranking/${ranking.id}`), isIndexable(ranking), ranking.id);
});
