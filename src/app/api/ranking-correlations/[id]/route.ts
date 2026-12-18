import { allRankings, getRanking } from "@/lib/data";
import { rankingCorrelations } from "@/lib/ranking-correlations";
import { confounderNote, recommendedComparisons } from "@/lib/comparison-score";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ranking = getRanking((await params).id);
  if (!ranking) return Response.json({ error: "Ranking not found" }, { status: 404 });
  const byId = new Map(allRankings().map((x) => [x.id, x]));
  const comparisons = recommendedComparisons(ranking, rankingCorrelations(ranking, allRankings()), (id) => byId.get(id)).slice(3).map(({ ranking: other, rho, count, leftTotal, rightTotal, relation, confounder, score, criteria }, i) => ({
    id: other.id, title: other.title, sourceName: other.source.name, sourceUrl: other.source.url,
    rho, count, leftTotal, rightTotal, relation, note: confounderNote(rho, confounder), position: i + 4, score, criteria,
  }));
  return Response.json(comparisons, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
}
