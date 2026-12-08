import { getRanking } from "@/lib/data";
import { renderPoster } from "@/lib/poster";

/** Infographic poster shown on popular and latest ranking cards (src/lib/poster.tsx); 404 for other rankings.
 *  Cards link it with ?v=<hash of design + data>, so a versioned URL can be cached for good. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = getRanking((await params).id);
  if (!r) return new Response("Ranking not found", { status: 404 });
  const versioned = new URL(request.url).searchParams.has("v");
  return renderPoster(r, {
    "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300, s-maxage=3600",
    "X-Robots-Tag": "noindex",
  });
}
