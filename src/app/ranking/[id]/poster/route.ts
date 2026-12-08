import { getRanking } from "@/lib/data";
import { renderPoster } from "@/lib/poster";
import { parseLook } from "@/lib/poster-spec";

/** Infographic poster (src/lib/poster.tsx). Popular and latest rankings have their own design; any ranking can be drawn
 *  with a grid-assigned look (?k=chart&p=palette&a=three,art,names, see groupLooks), else 404.
 *  Cards link it with ?v=<hash of design + data>, so a versioned URL can be cached for good. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = getRanking((await params).id);
  if (!r) return new Response("Ranking not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  const versioned = query.has("v");
  const look = query.has("k") ? parseLook(query) : undefined;
  if (query.has("k") && !look) return new Response("Invalid poster look", { status: 400 });
  return renderPoster(r, {
    "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300, s-maxage=3600",
    "X-Robots-Tag": "noindex",
  }, look);
}
