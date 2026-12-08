import Link from "next/link";
import { getCategory } from "@/lib/categories";
import { flagEmoji } from "@/lib/format";
import type { RankingCardData } from "@/lib/types";
import Mark from "./Mark";
import RankBadge from "./RankBadge";
import CopyRankingLink from "./CopyRankingLink";
import FreshnessBadge from "./FreshnessBadge";

export default function RankingCard({ ranking: r }: { ranking: RankingCardData }) {
  return (
    <div className="ranking-card-shell">
      <Link className="card" href={`/ranking/${r.id}`} prefetch={false}>
      {r.poster && (
        <span className="card-cover" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- infographic PNG drawn per ranking, CDN-cached */}
          <img src={r.poster} alt="" width={960} height={576} loading="lazy" decoding="async" />
        </span>
      )}
      <span className="tag">
        {r.scope && `${flagEmoji(r.scope)} `}
        {r.icon} {getCategory(r.category)?.name}
      </span>
      <h3 className="card-title" title={r.title}>{r.title}</h3>
      <FreshnessBadge year={r.year} editionYear={r.editionYear} />
      {r.headline && <p className="card-headline">{r.headline}</p>}
      <ol>
        {r.top.map((t) => (
          <li key={t.name}>
            <RankBadge rank={t.rank} />
            <span className="entry">
              {t.logo && <Mark icon="" logo={t.logo} />}
              <span className="entry-name" title={t.name}>{(!r.scope && !r.entityType) || r.entityType === "bank" ? t.flag : null} {t.name}</span>
            </span>
            <span className="v">{t.formatted}</span>
          </li>
        ))}
      </ol>
      <span className="more">
        {r.entryCount} entries →
      </span>
    </Link>
      <CopyRankingLink id={r.id} title={r.title} />
    </div>
  );
}
