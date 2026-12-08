import Link from "next/link";
import { getCategory } from "@/lib/categories";
import { flagEmoji } from "@/lib/format";
import type { RankingCardData } from "@/lib/types";
import CopyRankingLink from "./CopyRankingLink";
import FreshnessBadge from "./FreshnessBadge";

/** One ranking in a list: chart poster on the left, category, title and the conclusion headline on the right. */
export default function RankingCard({ ranking: r }: { ranking: RankingCardData }) {
  const leader = r.top[0];
  return (
    <div className="ranking-card-shell">
      <Link className="card card-row" href={`/ranking/${r.id}`} prefetch={false}>
        <span className="card-cover" aria-hidden="true">
          {r.poster
            // eslint-disable-next-line @next/next/no-img-element -- infographic PNG drawn per ranking, CDN-cached
            ? <img src={r.poster} alt="" width={960} height={576} loading="lazy" decoding="async" />
            // Default poster for a ranking with no chart poster (no rows yet): its icon and title on the brand panel.
            : <span className="card-cover-empty"><span className="card-cover-icon">{r.icon}</span><span className="card-cover-title">{r.title}</span></span>}
        </span>
        <span className="card-body">
          <span className="tag">
            {r.scope && `${flagEmoji(r.scope)} `}
            {r.icon} {getCategory(r.category)?.name}
          </span>
          <h3 className="card-title" title={r.title}>{r.title}</h3>
          <p className="card-headline">{r.headline ?? (leader ? `#1 ${leader.name} · ${leader.formatted}` : "")}</p>
          <span className="card-meta">
            <FreshnessBadge year={r.year} editionYear={r.editionYear} />
            <span className="more">{r.entryCount.toLocaleString("en-US")} entries →</span>
          </span>
        </span>
      </Link>
      <CopyRankingLink id={r.id} title={r.title} />
    </div>
  );
}
