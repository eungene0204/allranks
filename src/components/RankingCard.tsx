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
          <CardTop3 r={r} />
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

/** Top 3 at a glance: bar length is each value over #1's (CSS width %), so the gap reads before the click. When the
 *  three are too close for bars to differ, each row prints its distance from #1 instead (toRankingCard). `mini` stacks
 *  each bar under its name and value, for narrow home-page slots (list rows, tiles, the sidebar). */
export function CardTop3({ r, mini = false }: { r: RankingCardData; mini?: boolean }) {
  if (r.top.length < 2) return null;
  // Flags where the rows are countries (the table's rule): not for a list inside one country or a list of things.
  const flags = (!r.scope && !r.entityType) || r.entityType === "bank";
  return (
    <ol className={mini ? "card-top3 mini" : "card-top3"} aria-label="Top 3">
      {r.top.map((t) => (
        <li key={`${t.rank}-${t.name}`} className={t.hl ? "hl" : undefined}>
          <span className="ct-rank">{t.rank}</span>
          <span className="ct-name">{flags && t.flag ? `${t.flag} ` : ""}{t.name}</span>
          {t.pct !== null && <span className="ct-track" aria-hidden="true"><i style={{ width: `${Math.max(t.pct, 1.5).toFixed(1)}%` }} /></span>}
          {t.formatted && <span className="ct-val">{t.formatted}</span>}
          {t.gap && <span className="ct-gap">{t.gap}</span>}
        </li>
      ))}
    </ol>
  );
}
