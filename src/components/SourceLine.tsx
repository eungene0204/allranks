import { sourceCredit } from "@/lib/publishers";
import type { Ranking } from "@/lib/types";

const DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

const Ext = ({ href, children }: { href?: string; children: React.ReactNode }) =>
  href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <>{children}</>;

/** "Source: … · fetched Oct 14, 2026" footer shared by ranking and country pages. */
/** `note={false}` where the page prints the source note itself (the ranking page, under Sources & methodology). */
export default function SourceLine({ ranking: r, note = true }: { ranking: Ranking; note?: boolean }) {
  const sample = r.source.kind === "manual" && r.source.verified === false;
  const credit = sourceCredit(r.source);
  return (
    <p className="source">
      Source: <Ext href={credit.publisherUrl}>{credit.publisher}</Ext>
      {/* Read through an intermediate table: say so, and link it, rather than label Wikipedia with the publisher's name. */}
      {credit.via && <> · rows compiled from <Ext href={credit.via.url}>{credit.via.name}</Ext>’s table of that data</>}
      {r.source.license && ` · ${r.source.license}`} · {r.source.kind === "manual" ? "manually compiled" : r.source.kind === "agent" ? "collected by AI" : "fetched"}{" "}
      <time dateTime={r.updatedAt}>{DAY.format(new Date(r.updatedAt))}</time>
      {sample && <span className="muted"> · editorial ranking not independently verified</span>}
      {r.source.kind === "agent" && r.source.verified === false && <span className="muted"> · not yet human-verified</span>}
      {note && r.source.note && (sample || r.source.kind !== "manual") && <span className="muted"> — {r.source.note}</span>}
    </p>
  );
}
