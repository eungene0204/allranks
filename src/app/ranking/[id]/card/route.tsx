import { cardFormat, cardTemplate } from "@/lib/brand";
import { renderCard, studioAllowed } from "@/lib/card";
import { getRanking } from "@/lib/data";

/**
 * Branded share card: /ranking/<id>/card?format=wide|square|portrait|story&template=bars|leader[&download=1].
 * headline / sub / rows overrides are only read for the /studio editor (studioAllowed).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const r = getRanking((await params).id);
  if (!r) return new Response("Ranking not found", { status: 404 });
  const q = new URL(request.url).searchParams;
  const format = cardFormat(q.get("format"));
  const studio = studioAllowed(q.get("key"));
  const rows = Number(q.get("rows"));
  return renderCard(r, {
    format,
    template: cardTemplate(q.get("template")),
    snapshot: q.get("story") === "snapshot",
    ...(studio ? { headline: q.get("headline")?.slice(0, 160), subtitle: q.get("sub")?.slice(0, 160), rows: rows >= 1 && rows <= 20 ? rows : undefined } : {}),
  }, {
    "Cache-Control": studio && q.has("headline") ? "private, no-store" : "public, max-age=3600, s-maxage=86400",
    ...(q.get("download") === "1" ? { "X-Robots-Tag": "noindex", "Content-Disposition": `attachment; filename="allranks-${r.id}-${format}.png"` } : {}),
  });
}
