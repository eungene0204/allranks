import Link from "next/link";
import { countryInfo } from "@/lib/data";
import { formatValue } from "@/lib/format";
import { rankingEntity } from "@/lib/entity";
import type { Ranking } from "@/lib/types";
import { collectionNote, usesSnapshotYear } from "@/lib/ranking-content";
import { contentModified } from "@/lib/content-version";
import FreshnessBadge from "./FreshnessBadge";
import { classifySemantics, LOW_CONFIDENCE, SEMANTIC_LABEL } from "@/lib/semantics";

const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

/** "Sources & methodology": the last section of the ranking story — source, period, definition, coverage and how to read #1. */
export default function RankingContext({ ranking: r }: { ranking: Ranking }) {
  const urls = [...new Set([r.source.url, ...(r.source.urls ?? [])].filter((url): url is string => Boolean(url)))];
  const period = r.asOf ? MONTH.format(new Date(`${r.asOf}-01T00:00:00Z`)) : String(r.year);
  const editorialSongs = r.id === "rolling-stone-best-rock-songs-21st-century-2026";
  const scope = r.scope ? countryInfo(r.scope)?.name ?? r.scope : r.entityType === "sector" ? "United States industries" : editorialSongs ? "Songs selected worldwide" : r.entityType === "product" ? "Worldwide" : r.entityType === "bank" ? "Global banks" : r.entityType === "institution" ? "Global institutions" : r.entityType ? "Global entities" : "Worldwide";
  const sem = classifySemantics(r);
  // Rank-only lists (QS, charts): the stored value is a position, so "lowest value first" would describe the number, not the list.
  const isPositions = sem.type === "rank-order" || /^ranks?$|\bposition\b/i.test(r.unit) || r.prefix === "#";
  const countryCount = new Set(r.items.flatMap((item) => item.country ? [item.country] : [])).size;
  const range = r.items.reduce(({ min, max }, item) => ({
    min: Math.min(min, item.value), max: Math.max(max, item.value),
  }), { min: Infinity, max: -Infinity });

  return (
    <section className="ranking-context" aria-labelledby="ranking-context-title">
      <div className="ranking-context-heading"><h2 id="ranking-context-title">Sources &amp; methodology</h2><FreshnessBadge year={r.year} editionYear={r.editionYear} /></div>
      <dl className="ranking-context-grid">
        <div>
          <dt>Source</dt>
          <dd>
            {urls[0] ? <a href={urls[0]} target="_blank" rel="noopener noreferrer">{r.source.name} ↗</a> : r.source.name}
            {urls.length > 1 && (
              <span className="ranking-context-links">
                {urls.slice(1).map((url, i) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">Reference {i + 2} ↗</a>)}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt>{usesSnapshotYear(r) ? "Snapshot year" : "Reference period"}</dt>
          <dd>{period}<span className="ranking-context-secondary">Dataset updated {DAY.format(new Date(contentModified(r)))}. {usesSnapshotYear(r) ? "This snapshot can contain observations from different years; it is not a common measurement date." : "The badge reflects the reference year, not the update date."}</span></dd>
        </div>
        <div className="ranking-context-definition">
          <dt>Definition</dt>
          <dd>{r.desc || "Not specified in this dataset. Consult the original source."}</dd>
        </div>
        <div>
          <dt>Unit</dt>
          <dd>{r.unit || "Not specified in this dataset"}</dd>
        </div>
        <div>
          <dt>Coverage &amp; value range</dt>
          <dd>
            {scope} · {r.items.length.toLocaleString("en-US")} listed {rankingEntity(r).many}
            {rankingEntity(r).inCountries && <span className="ranking-context-secondary">Across {countryCount} country/territory labels</span>}
            {r.items.length > 0 && <span className="ranking-context-secondary">Values: {formatValue(r, range.min)} to {formatValue(r, range.max)}</span>}
          </dd>
        </div>
        <div>
          <dt>Ranking direction</dt>
          <dd>{isPositions ? "The source’s published order" : r.order === "asc" ? "Lowest value first (ascending)" : "Highest value first (descending)"}<span className="ranking-context-secondary">{isPositions ? `#1 is the source’s first place; positions say who is ahead, not by how much.` : sem.direction === "higher-is-worse" ? `#1 has the ${r.order === "asc" ? "lowest" : "highest"} value; for this measure a higher value is the worse outcome.` : sem.direction === "higher-is-better" ? `#1 has the ${r.order === "asc" ? "lowest" : "highest"} value on the publisher’s scale.` : `#1 is the ${r.order === "asc" ? "lowest" : "highest"} listed value, not necessarily the best outcome.`}</span></dd>
        </div>
        {sem.type !== "unclassified" && <div>
          <dt>Kind of number</dt>
          <dd>{SEMANTIC_LABEL[sem.type]}{sem.stockOrFlow === "stock" ? " · stock (a level at one point)" : sem.stockOrFlow === "flow" ? " · flow (an amount over the period)" : ""}
            <span className="ranking-context-secondary">{sem.confidence >= LOW_CONFIDENCE ? "Classified from the title, unit, definition and source; it decides which comparisons this page makes." : "Low-confidence classification: this page uses neutral wording and no ratio comparisons."}</span></dd>
        </div>}
      </dl>
      <p className="ranking-context-note"><strong>What the list covers:</strong> {collectionNote(r)}</p>
      {r.source.note && <p className="ranking-context-note"><strong>Source notes:</strong> {r.source.note}</p>}
      <p className="ranking-context-footnote"><Link href="/methodology">Collection &amp; methodology →</Link></p>
    </section>
  );
}
