import { getRanking } from "@/lib/data";
import { OG_H, renderPoster } from "@/lib/poster";
import { renderTallPoster } from "@/lib/poster-tall";
import { parseLook } from "@/lib/poster-spec";

/** Infographic poster (src/lib/poster.tsx). Popular and latest rankings have their own design; any ranking can be drawn
 *  with a grid-assigned look (?k=chart&p=palette&a=three,art,names, see groupLooks), else 404.
 *  ?f=tall draws the same spec as a 1080×1350 portrait poster (src/lib/poster-tall.tsx); ?f=og as a 1200×630 link preview.
 *  Cards link it with ?v=<hash of design + data>, so a versioned URL can be cached for good. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = getRanking((await params).id);
  if (!r) return new Response("Ranking not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  const versioned = query.has("v");
  const look = query.has("k") ? parseLook(query) : undefined;
  if (query.has("k") && !look) return new Response("Invalid poster look", { status: 400 });
  const format = query.get("f");
  if (format && format !== "tall" && format !== "og") return new Response("Invalid poster format", { status: 400 });
  const headers = {
    "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300, s-maxage=3600",
    "X-Robots-Tag": "noindex",
    ...(query.get("download") === "1" ? { "Content-Disposition": `attachment; filename="allranks-${r.id}-poster${format ? `-${format}` : ""}.png"` } : {}),
  };
  // ?story=snapshot: images shown beside the snapshot headline (home cards, "You may also like", Daily Chart) must say the same thing.
  const snapshot = query.get("story") === "snapshot";
  return format === "tall" ? renderTallPoster(r, headers, look, snapshot) : renderPoster(r, headers, look, format === "og" ? OG_H : undefined, snapshot);
}
