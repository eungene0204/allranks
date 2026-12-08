import Link from "next/link";
import { getCategory } from "@/lib/categories";
import { allRankings } from "@/lib/data";
import { flagEmoji } from "@/lib/format";
import { recommendedRankings } from "@/lib/recommended-rankings";
import { relatedReadings } from "@/lib/related-readings";
import { rankingHeadline } from "@/lib/story";
import { groupLooks, lookPosterUrl, posterSpec, posterUrl } from "@/lib/poster-spec";
import type { Ranking } from "@/lib/types";

/** Visual "You may also like" grid closing a ranking page: share-card thumbnail (carrying the conclusion headline), category and title. */
export default function RecommendedRankings({ ranking: r }: { ranking: Ranking }) {
  const rankings = allRankings();
  const relations = recommendedRankings(r, rankings, relatedReadings(r, rankings).map((o) => o.id));
  const picks = relations.map((x) => x.ranking);
  const reason = new Map(relations.map((x) => [x.ranking.id, x.reason]));
  if (picks.length === 0) return null;
  // Each card gets an infographic poster; rankings without their own design share one look plan, so the six differ.
  const own = picks.flatMap((o) => { const s = posterUrl(o) ? posterSpec(o) : undefined; return s ? [s] : []; });
  const looks = groupLooks(picks.filter((o) => !posterUrl(o)), own);
  // story=snapshot: the alt text and card show the snapshot headline, so the image must too.
  const poster = (o: Ranking) => posterUrl(o, undefined, true) ?? lookPosterUrl(o, looks.get(o.id)!, true);
  return (
    <section className="also-like" aria-labelledby="also-like-title">
      <h2 id="also-like-title">You may also like</h2>
      <ul className="also-like-grid">
        {picks.map((o) => (
            <li key={o.id}>
              <Link href={`/ranking/${o.id}`} prefetch={false} className="also-like-card">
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
    </section>
  );
}
