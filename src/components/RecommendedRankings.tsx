import Link from "next/link";
import { getCategory } from "@/lib/categories";
import { allRankings } from "@/lib/data";
import { flagEmoji } from "@/lib/format";
import { selectRecommendations, type RecommendationIndex } from "@/lib/recommended-rankings";
import generated from "../generated/ranking-recommendations.json";
import { relatedReadings } from "@/lib/related-readings";
import { rankingHeadline } from "@/lib/story";
import { gridPosterUrls } from "@/lib/poster-spec";
import type { Ranking } from "@/lib/types";

/** Visual "You may also like" grid closing a ranking page: share-card thumbnail (carrying the conclusion headline), category and title. */
export default function RecommendedRankings({ ranking: r, exclude = [] }: { ranking: Ranking; exclude?: string[] }) {
  const rankings = allRankings();
  const relations = selectRecommendations(r, rankings, generated.index as RecommendationIndex, [...relatedReadings(r, rankings).map((o) => o.id), ...exclude]);
  const picks = relations.map((x) => x.ranking);
  const reason = new Map(relations.map((x) => [x.ranking.id, x.reason]));
  if (picks.length === 0) return null;
  // Each card gets an infographic poster planned for the six together (design, colours and chart differ).
  // story=snapshot: the alt text and card show the snapshot headline, so the image must too.
  const visual = picks.slice(0, 6);
  const posters = gridPosterUrls(visual);
  const poster = (o: Ranking) => posters.get(o.id)!;
  return (
    <section className="also-like" aria-labelledby="also-like-title">
      <h2 id="also-like-title">You may also like</h2>
      <ul className="also-like-grid">
        {visual.map((o) => (
            <li key={o.id}>
              <Link href={`/ranking/${o.id}`} prefetch={false} className="also-like-card" data-track="related_ranking">
                {/* eslint-disable-next-line @next/next/no-img-element -- the branded card PNG is already sized and CDN-cached */}
                <img src={poster(o)} alt={`${o.title}: ${rankingHeadline(o)}`} width={960} height={576} loading="lazy" decoding="async" />
                <span className="also-like-tag">{o.scope && `${flagEmoji(o.scope)} `}{getCategory(o.category)?.name}</span>
                <strong>{o.title}</strong>
                <span className="also-like-why">{reason.get(o.id)}</span>
                <span className="also-like-title">{o.asOf ?? o.year} · {o.items.length.toLocaleString("en-US")} entries</span>
              </Link>
            </li>
        ))}
      </ul>
      {picks.length > visual.length && <ul className="directory-list">{picks.slice(visual.length).map(o=><li key={o.id}><Link href={`/ranking/${o.id}`} prefetch={false}>{o.title}</Link><span className="muted">{reason.get(o.id)}</span></li>)}</ul>}
    </section>
  );
}
