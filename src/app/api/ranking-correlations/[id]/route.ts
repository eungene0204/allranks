import { allRankings, getRanking } from "@/lib/data";
import { rankingCorrelations } from "@/lib/ranking-correlations";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ranking = getRanking((await params).id);
  if (!ranking) return Response.json({ error: "Ranking not found" }, { status: 404 });
  const comparisons = rankingCorrelations(ranking, allRankings()).slice(3).map(({ ranking: other, rho, count, leftTotal, rightTotal }) => ({
    id: other.id, title: other.title, sourceName: other.source.name, sourceUrl: other.source.url,
    rho, count, leftTotal, rightTotal,
  }));
  return Response.json(comparisons, { headers: { "Cache-Control": "no-store" } });
}
