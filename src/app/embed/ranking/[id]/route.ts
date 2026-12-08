import { BRAND } from "@/lib/brand";
import { getRanking } from "@/lib/data";
import { canonicalUrl } from "@/lib/seo";
import { rankingLeadStory } from "@/lib/lead-story";
import { storyBars, storyPeriod } from "@/lib/story";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Self-contained chart for other sites' iframes: /embed/ranking/<id>?rows=10.
 * A route handler instead of a page so the site header, analytics and ads never load inside someone else's article.
 * Not indexed (the ranking page is the canonical copy); every link points back to it.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = getRanking((await params).id);
  if (!r) return new Response("Ranking not found", { status: 404 });
  const rows = Math.min(20, Math.max(3, Number(new URL(request.url).searchParams.get("rows")) || 10));
  const url = canonicalUrl(`/ranking/${r.id}`);
  const link = `${url}?utm_source=embed&utm_medium=iframe`;
  const lead = await rankingLeadStory(r);
  const bars = storyBars(r, rows, lead.focus).map((b) => `<li${b.hl ? ' class="hl"' : ""}>
      <span class="rk">${b.rank}</span>
      <span class="nm">${b.flag ? `${b.flag} ` : ""}${esc(b.name)}</span>
      <span class="tr">${b.pct === null ? "" : `<i style="width:${Math.max(b.pct, 1.5).toFixed(1)}%"></i>`}</span>
      <span class="vl">${esc(b.formatted)}</span>
    </li>`).join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow"><link rel="canonical" href="${esc(url)}">
<title>${esc(r.title)} – AllRanks</title>
<style>
*{box-sizing:border-box}body{margin:0;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;background:${BRAND.paper};color:${BRAND.ink}}
.c{padding:18px 20px 14px;border-top:5px solid ${BRAND.accent}}
.k{display:flex;justify-content:space-between;font-size:12px;font-weight:700;letter-spacing:.12em;color:${BRAND.accentInk}}.k span:last-child{font-weight:400;letter-spacing:0;color:${BRAND.muted}}
h1{margin:8px 0 2px;font-size:20px;line-height:1.25}p{margin:0;color:${BRAND.muted};font-size:13px}
ol{list-style:none;margin:14px 0 10px;padding:0}li{display:grid;grid-template-columns:28px minmax(0,1.4fr) minmax(40px,2fr) auto;align-items:center;gap:10px;padding:6px 0;border-top:1px solid ${BRAND.line}}
.rk{font-weight:700;color:${BRAND.muted}}.hl .rk{color:${BRAND.accentInk}}
.nm{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:600}.tr{height:10px;background:${BRAND.track};border-radius:3px}.tr i{display:block;height:100%;background:${BRAND.gray};border-radius:3px}.hl .tr i{background:${BRAND.accent}}.vl{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
footer{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;font-size:12px;color:${BRAND.muted}}a{color:${BRAND.accentInk}}footer a{font-weight:700}
@media (max-width:420px){li{grid-template-columns:24px minmax(0,1fr) auto}.tr{display:none}}
</style></head><body><div class="c">
<div class="k"><span>ALLRANKS</span><span>${esc(storyPeriod(r))}</span></div>
<h1>${esc(lead.text)}</h1>
<p>${esc(r.title)} · ${esc(r.unit)}</p>
<ol>${bars}</ol>
<footer><span>Source: ${r.source.url ? `<a href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.name)}</a>` : esc(r.source.name)}</span>
<a href="${esc(link)}" target="_blank" rel="noopener">Full ranking of ${r.items.length} on AllRanks →</a></footer>
</div></body></html>`;

  return new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=3600, s-maxage=86400",
    "X-Robots-Tag": "noindex, follow",
    "Content-Security-Policy": "frame-ancestors *",
  } });
}
