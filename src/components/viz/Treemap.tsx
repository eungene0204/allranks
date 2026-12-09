import Link from "next/link";
import { formatValue, ranked } from "@/lib/format";
import { squarify } from "@/lib/treemap";
import type { Ranking } from "@/lib/types";
import { chartCoverage } from "@/lib/viz";
import { rankingEntity } from "@/lib/entity";

const SHOWN = 40; // tiles beyond this are merged into one "Other" tile
const W = 100;
const H = 50;

/** Additive totals (GDP, population, tonnes…): each entry's area is its share of the sum of the whole list. */
export default function Treemap({ ranking: r, focus = [] }: { ranking: Ranking; focus?: string[] }) {
  const e = ranked(r).filter((x) => x.value > 0);
  if (e.length < 5) return null;
  const total = e.reduce((s, x) => s + x.value, 0);
  const head = e.slice(0, SHOWN);
  const rest = e.slice(SHOWN);
  const other = rest.length ? rest.reduce((s, x) => s + x.value, 0) : 0;
  type T = (typeof head)[number] & { other?: boolean };
  const items: { value: number; item: T }[] = head.map((x) => ({ value: x.value, item: x }));
  if (other) items.push({ value: other, item: { rank: 0, name: `${rest.length} others`, country: "", flag: "", value: other, other: true } });
  const tiles = squarify(items, W, H);
  const pct = (v: number) => `${((v / total) * 100).toLocaleString("en-US", { maximumFractionDigits: v / total < 0.1 ? 1 : 0 })}%`;

  return (
    <figure className="viz">
      <div className="tm" role="img" aria-label={`Treemap of ${r.title}: ${e[0].name} holds ${pct(e[0].value)} of the total, ${e[1].name} ${pct(e[1].value)}, ${e[2].name} ${pct(e[2].value)}.`}>
        {tiles.map(({ x, y, w, h, item: t }) => {
          const wp = (w / W) * 100;
          const hp = (h / H) * 100;
          // The entries the headline is about carry the accent; every other tile stays grey.
          const shade = t.other ? "none" : focus.includes(t.name) ? "hl" : "";
          const style = { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${wp}%`, height: `${hp}%` };
          // A name is drawn only where it fits whole (13px bold ≈ 7.8px a character, plus padding): on every screen when it fits a
          // 343px phone plot, on wide screens only (.wide-only) when it fits a 600px plot, otherwise not at all (the tooltip has it).
          const need = ((!r.scope && t.flag ? 3 : 0) + t.name.length) * 7.8 + 16;
          const fits = (px: number) => (wp / 100) * px >= need;
          const label = wp >= 5.5 && hp >= 9 && fits(600);
          const body = (
            <>
              {label ? (
                <>
                  <b className={fits(343) ? undefined : "wide-only"}>{!r.scope && t.flag ? `${t.flag} ` : ""}{t.name}</b>
                  {hp >= 20 && wp >= 8 && <span className={fits(343) ? undefined : "wide-only"}>{pct(t.value)}</span>}
                </>
              ) : (
                wp >= 3.5 && hp >= 7 && !r.scope && t.flag && (wp / 100) * 600 >= 30 && <b className={(wp / 100) * 343 >= 30 ? undefined : "wide-only"}>{t.flag}</b>
              )}
            </>
          );
          const title = `${t.name}: ${formatValue(r, t.value)} · ${pct(t.value)} of the total${t.other ? "" : ` (#${t.rank})`}`;
          return !r.scope && !t.other && t.country ? (
            <Link key={t.name} className={`tm-tile ${shade}`} style={style} href={`/country/${t.country}`} prefetch={false} data-tip={title}>
              {body}
            </Link>
          ) : (
            <div key={t.name} className={`tm-tile ${shade}`} style={style} data-tip={title}>
              {body}
            </div>
          );
        })}
      </div>
      <figcaption className="viz-cap">
        {/* "Highlighted: …" is said once, under the chart (src/app/ranking/[id]/page.tsx). */}
        Each tile’s area is its share of the combined total of {formatValue(r, total)}{chartCoverage(r).note ? "" : ` (${e.length} ${rankingEntity(r).many})`}.
        {rest.length > 0 && ` The smallest ${rest.length} are merged into one grey tile.`}
        {chartCoverage(r).note && ` ${chartCoverage(r).note}`}
      </figcaption>
    </figure>
  );
}
