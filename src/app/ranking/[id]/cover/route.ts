import { rankingCoverSvg } from "@/lib/cover";
import { getRanking } from "@/lib/data";

/** Decorative card cover drawn from the ranking's own numbers (see src/lib/cover.ts). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = getRanking((await params).id);
  if (!r) return new Response("Ranking not found", { status: 404 });
  return new Response(rankingCoverSvg(r), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
