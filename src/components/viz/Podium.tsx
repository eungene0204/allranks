import Link from "next/link";
import { formatShare, formatValue, ranked } from "@/lib/format";
import type { Ranking } from "@/lib/types";
import Mark from "../Mark";


/** A short list with a clear winner: the top three as big numbers, the rest as small chips. */
export default function Podium({ ranking: r, focus = [] }: { ranking: Ranking; focus?: string[] }) {
  const e = ranked(r);
  if (e.length < 4) return null;
  const top = e.slice(0, 3);
  const rest = e.slice(3);
  const lead = top[0].value;

  return (
    <figure className="viz">
      <div className="pd">
        {top.map((x, i) => {
          const hl = focus.length ? focus.includes(x.name) : i === 0;
          const inner = (
            <>
              <span className="pd-rank">{x.rank}</span>
              <span className="pd-name">
                {x.logo ? <Mark icon="" logo={x.logo} /> : !r.scope && <span>{x.flag}</span>}
                <span data-tip={x.name}>{x.name}</span>
              </span>
              <b className="pd-val">{formatValue(r, x.value)}</b>
              <span className="pd-rel">{i === 0 ? r.unit : `${formatShare(x.value, lead)} of #1`}</span>
              <span className="pd-bar"><i style={{ width: `${(x.value / lead) * 100}%` }} /></span>
            </>
          );
          const cls = hl ? "pd-card hl" : "pd-card";
          return r.scope ? <div key={x.name} className={cls}>{inner}</div> : <Link key={x.name} className={cls} href={`/country/${x.country}`} prefetch={false}>{inner}</Link>;
        })}
      </div>
      {rest.length > 0 && (
        <ul className="pd-rest">
          {rest.map((x) => (
            <li key={x.name} data-tip={`#${x.rank} ${x.name}: ${formatValue(r, x.value)}`}>
              <span className="muted">#{x.rank}</span> {!r.scope && x.flag} {x.name} <b>{formatValue(r, x.value)}</b>
            </li>
          ))}
        </ul>
      )}
      <figcaption className="viz-cap">The bar under each card is its value as a share of the leader’s.</figcaption>
    </figure>
  );
}
