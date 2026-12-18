import { NextRequest, NextResponse } from "next/server";
import { getRanking } from "@/lib/data";
import { getRankingMovers, supportsMovers } from "@/lib/ranking-history";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ranking = getRanking((await params).id);
  const span = Number(request.nextUrl.searchParams.get("span") ?? "1");
  if (!ranking || !supportsMovers(ranking) || ![1, 5].includes(span))
    return NextResponse.json({ error: "Ranking not found" }, { status: 404 });
  try {
    const movers = await getRankingMovers(ranking, span);
    if (!movers) return NextResponse.json({ error: "Comparable data for both years is unavailable" }, { status: 404 });
    return NextResponse.json(movers, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } });
  } catch (error) {
    console.error(`Ranking movers failed for ${ranking.id}:`, error);
    return NextResponse.json({ error: "The source is temporarily unavailable" }, { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  }
}
