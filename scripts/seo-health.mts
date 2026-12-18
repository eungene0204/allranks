// Run against a deployment from an external monitor or locally; no content mutation.
const base = (process.argv[2] ?? "http://localhost:3200").replace(/\/$/, "");
const checks = [
  { path: "/", expected: /<h1[\s>]/ },
  { path: "/robots.txt", expected: /Sitemap:/ },
  { path: "/sitemap.xml", expected: /<(?:sitemapindex|urlset)/ },
  { path: "/ranking/population", expected: /ranking-data-table/ },
];
let failed = false;
for (const check of checks) {
  const start = performance.now();
  try {
    const response = await fetch(base + check.path, {redirect:"manual", signal:AbortSignal.timeout(15000)});
    const body = await response.text();
    const ok = response.status === 200 && check.expected.test(body) && !/noindex/i.test(response.headers.get("x-robots-tag") ?? "");
    console.log(JSON.stringify({ path:check.path, status:response.status, milliseconds:Math.round(performance.now()-start), ok }));
    failed ||= !ok;
  } catch (error) {
    console.log(JSON.stringify({path:check.path, ok:false, error:String(error)}));
    failed = true;
  }
}
if (failed) process.exitCode = 1;
