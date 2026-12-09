import { rankingEntity } from "@/lib/entity";
import Link from "next/link";
import { countryInfo } from "@/lib/data";
import { formatValue, ranked } from "@/lib/format";
import type { Ranking } from "@/lib/types";
import { chartCoverage } from "@/lib/viz";

/** Additive totals: one 100% bar split by world region, each segment direct-labelled, with each region's top entries.
 *  Only the region of the headline's subject carries the accent; the other regions are grey. */
export default function Regions({ ranking: r, focus = [] }: { ranking: Ranking; focus?: string[] }) {
  const e = ranked(r).filter((x) => x.value > 0);
  if (e.length < 10) return null;
  const total = e.reduce((s, x) => s + x.value, 0);
  const by = new Map<string, typeof e>();
  for (const x of e) {
    const region = countryInfo(x.country)?.region || "Other";
    by.set(region, [...(by.get(region) ?? []), x]);
  }
  const parts = [...by]
    .map(([name, xs]) => ({ name, xs, value: xs.reduce((s, x) => s + x.value, 0) }))
    .sort((a, b) => b.value - a.value);
  const lead = parts.find((p) => p.xs.some((x) => x.name === (focus[0] ?? e[0].name)))?.name ?? parts[0]?.name;
  const tone = (name: string) => (name === lead ? "hl" : "g");
  const pct = (v: number) => (v / total) * 100;
  const fmtPct = (v: number) => `${pct(v).toLocaleString("en-US", { maximumFractionDigits: pct(v) < 10 ? 1 : 0 })}%`;

  return (
    <figure className="viz">
      <div className="rg" role="img" aria-label={`${r.title} by world region: ${parts.map((p) => `${p.name} ${fmtPct(p.value)}`).join(", ")}.`}>
        <div className="rg-bar">
          {parts.map((p) => (
            <div key={p.name} className={tone(p.name)} style={{ width: `${pct(p.value)}%` }} data-tip={`${p.name}: ${formatValue(r, p.value)} (${fmtPct(p.value)})`}>
              {pct(p.value) >= 7 && <span>{p.name} {fmtPct(p.value)}</span>}
            </div>
          ))}
        </div>
        <ul className="rg-list">
          {parts.map((p) => (
            <li key={p.name}>
              <div className="rg-head">
                <i className={tone(p.name)} />
                <b>{p.name}</b>
                <span className="muted">{fmtPct(p.value)} · {p.xs.length} {p.xs.length === 1 ? rankingEntity(r).one : rankingEntity(r).many}</span>
              </div>
              <div className="rg-top">
                {p.xs.slice(0, 3).map((x) => (
                  <Link key={x.name} href={`/country/${x.country}`} prefetch={false} data-tip={`${x.name}: ${formatValue(r, x.value)}`}>
                    {x.flag} {x.name} <span className="muted">{formatValue(r, x.value)}</span>
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="viz-cap">Share of the combined total of {formatValue(r, total)}, grouped by the world region each entry belongs to.{chartCoverage(r).note && ` ${chartCoverage(r).note}`}</figcaption>
    </figure>
  );
}
