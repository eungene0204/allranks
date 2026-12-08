import Link from "next/link";
import { ranked } from "@/lib/format";
import { headlineValue, storyBars } from "@/lib/story";
import type { Ranking } from "@/lib/types";
import { isAdditive } from "@/lib/viz";
import { isCountryList } from "@/lib/entity";

const SHOWN = 15;

/**
 * Short lists and medium additive lists: horizontal bars from zero, longest first. The entries the headline is about
 * carry the accent and everything else is grey; values sit at the end of each bar, so there is no legend to look up.
 */
/** Whether Bars draws anything: not for short lists, rank-valued lists or lists with no bar lengths (ordinal). */
export const barsDraw = (r: Ranking) => r.items.length >= 5 && r.unit !== "Rank" && storyBars(r, SHOWN).some((b) => b.pct !== null);

export default function Bars({ ranking: r, focus = [] }: { ranking: Ranking; focus?: string[] }) {
  const all = ranked(r);
  const bars = storyBars(r, SHOWN);
  // Editorial orders (songs, products, a bare source rank) carry no magnitude: the table below already lists them in order.
  if (all.length < 5 || r.unit === "Rank" || bars.every((b) => b.pct === null)) return null;
  const share = isAdditive(r) && !r.items.some((i) => i.value < 0);
  const total = share ? all.reduce((s, x) => s + x.value, 0) : 0;
  const link = isCountryList(r);
  const highlighted = focus.length > 0 ? focus : [all[0].name];

  return (
    <figure className="viz">
      <ol className="hb" role="img" aria-label={`Bar chart of ${r.title}: ${bars.slice(0, 5).map((b) => `${b.rank}. ${b.name} ${b.formatted}`).join("; ")}.`}>
        {bars.map((b, i) => {
          const x = all[i];
          const hl = highlighted.includes(b.name);
          const tip = `#${b.rank} ${b.name}: ${b.formatted}${share ? ` · ${((x.value / total) * 100).toFixed(1)}% of the total` : ""}`;
          const name = <>{link || r.entityType === "bank" ? `${b.flag} ` : ""}{b.name}</>;
          return (
            <li key={`${b.rank}-${b.name}`} className={hl ? "hl" : undefined} data-tip={tip}>
              <span className="hb-rank">{b.rank}</span>
              <span className="hb-name">{link && x.country ? <Link href={`/country/${x.country}`} prefetch={false}>{name}</Link> : name}</span>
              <span className="hb-track">
                {/* The value label keeps 8em at the end of the track, so the longest bar never runs under it. */}
                <i style={{ width: `calc((100% - 8em) * ${(Math.max(b.pct ?? 0, 0.8) / 100).toFixed(4)})` }} />
                <b>{headlineValue(r, x.value)}{share && <span className="muted"> · {Math.round((x.value / total) * 100)}%</span>}</b>
              </span>
            </li>
          );
        })}
      </ol>
      <figcaption className="viz-cap">
        Bars start at zero; length is each entry’s value ({r.unit}){share ? " and the percentage is its share of the listed total" : ""}.
        {all.length > SHOWN && ` The other ${all.length - SHOWN} are in the table below.`}
      </figcaption>
    </figure>
  );
}
