import "server-only";
import { formatValue, ranked } from "./format";
import type { GlobeLayer } from "@/components/GlobeExplorer";
import type { Ranking } from "./types";

// The rankings the home globe can be coloured by: widely known country measures that cover most of the world, so the
// colours say something on every continent. `top` says what #1 means in words a reader expects ("richest per person").
const LAYERS: { id: string; label: string; top: string }[] = [
  { id: "gdp-per-capita", label: "GDP per person", top: "richest per person" },
  { id: "happiness", label: "Happiness", top: "happiest" },
  { id: "internet-speed-fixed", label: "Broadband speed", top: "fastest" },
  { id: "corruption-perceptions", label: "Clean government", top: "least corrupt" },
  { id: "big-mac", label: "Big Mac price", top: "priciest" },
];

/** Globe layers for the rankings that exist and list at least 50 countries, each with every country's rank and value. */
export function globeLayers(rankings: Ranking[]): GlobeLayer[] {
  return LAYERS.flatMap(({ id, label, top }) => {
    const r = rankings.find((x) => x.id === id);
    const rows = r ? ranked(r).filter((e) => e.country) : [];
    if (!r || rows.length < 50) return [];
    const first = rows[0], last = rows[rows.length - 1];
    return [{
      id, label, title: r.title, top, count: rows.length,
      ranks: Object.fromEntries(rows.map((e) => [e.country!, { rank: e.rank, value: formatValue(r, e.value) }])),
      leader: { code: first.country!, flag: first.flag, name: first.name, value: formatValue(r, first.value) },
      last: { name: last.name, value: formatValue(r, last.value) },
    }];
  });
}
