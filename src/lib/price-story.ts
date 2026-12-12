import type { Ranking } from "./types";
import { ranked } from "./format.ts";
import { readerReason, STORY_READER, storyRow, times, withoutMark, type ScrollStoryData, type StoryStep } from "./scroll-story.ts";

// The home page's scroll story (FR-175): one discovery per scroll, each step ending on the question the next one answers.
//   1. the most expensive Big Mac → 2. how many times the cheapest → 3. the country is also rich (#≤10 GDP per capita)
//   → 4. yet its inflation ranks low (bottom half) → 5. price level ≠ price change → 6. South Korea, only when its places are a discovery.
// Every number, rank and name is read from data/rankings, never written here: when the Big Mac leader changes, the story
// follows it, and when the twist stops holding (the leader is not rich, or its inflation is not low) the story is dropped.
// Ranking pages build theirs generically (src/lib/scroll-story.ts); this one keeps its hand-written concept step.
// Pure (no server-only imports) so a check script can recompute it.

export const PRICE_STORY_IDS = { price: "big-mac", wealth: "gdp-per-capita", inflation: "inflation" } as const;

export function priceStory(rankings: Ranking[], name: (code: string) => string | undefined): ScrollStoryData | undefined {
  const byId = new Map(rankings.map((r) => [r.id, r]));
  const price = byId.get(PRICE_STORY_IDS.price), wealth = byId.get(PRICE_STORY_IDS.wealth), inflation = byId.get(PRICE_STORY_IDS.inflation);
  if (!price || !wealth || !inflation) return undefined;
  const list = ranked(price).filter((e) => e.country);
  const top = list[0], bottom = list.at(-1);
  // A shared #1 or a shared last place has no single country to name.
  if (!top || !bottom || list[1]?.rank === 1 || list.at(-2)?.value === bottom.value || top.value <= 0 || bottom.value <= 0) return undefined;
  const code = top.country, reader = STORY_READER;

  const rows = [
    storyRow(price, "price", "Big Mac price", [code, bottom.country, reader], name, "Price level — what things cost"),
    storyRow(wealth, "wealth", "GDP per capita", [code, reader], name),
    storyRow(inflation, "inflation", "Inflation", [code, reader], name, "Price change — how fast costs rise"),
  ];
  const [p, w, i] = rows;
  if (rows.some((row) => !row.marks[code]) || !p.marks[bottom.country]) return undefined;
  const lead = p.marks[code], low = p.marks[bottom.country];
  // The twist needs both halves: the country is rich (top 10) and its inflation sits in the bottom half of the list.
  if (w.marks[code].rank > 10 || i.marks[code].rank <= i.n / 2) return undefined;
  const k = p.marks[reader], kw = w.marks[reader], ki = i.marks[reader];
  const named = reader === code || reader === bottom.country;
  const reason = !named && k && kw && ki ? readerReason(rows, reader) : undefined;
  const ratio = times(top.value / bottom.value);
  const all = ["row-price", `price-${code}`, "row-wealth", `wealth-${code}`, "row-inflation", `inflation-${code}`];

  const steps: StoryStep[] = [
    { text: `${lead.flag} ${lead.name} has the most expensive Big Mac in the world: ${lead.value}`,
      ask: "OK — it’s pricey there.", focus: all.slice(0, 2),
      figure: { value: "#1", caption: `of ${p.n}`, label: `of ${p.n} countries` } },
    { text: `That is ${ratio} the price in ${low.flag} ${low.name} (${low.value}), the cheapest of the ${p.n}`,
      ask: "That big a gap?", focus: [...all.slice(0, 2), `price-${low.code}`],
      figure: { value: ratio, caption: low.name, label: `vs ${low.name}` } },
    { text: `${lead.name} is also among the richest: #${w.marks[code].rank} of ${w.n} for GDP per capita (${w.marks[code].value})`,
      ask: "So it costs more because it’s rich?", focus: all.slice(0, 4),
      figure: { value: `#${w.marks[code].rank}`, caption: "GDP per capita", label: "GDP per capita" } },
    { text: `Yet for inflation it ranks only #${i.marks[code].rank} of ${i.n}: prices rose ${i.marks[code].value} in ${i.period}`,
      ask: "Why so low, when everything costs so much?", focus: all,
      figure: { value: `#${i.marks[code].rank}`, caption: "inflation", label: "inflation (#1 = fastest)" } },
    { text: `A high price level and a high inflation rate are different things. The Big Mac shows what things cost; inflation shows how fast that cost is changing. ${lead.name}’s prices are high — and barely moving`,
      ask: "Ah, so that’s the difference.", focus: [...all, "note"] },
  ];
  if (reason) steps.push({ text: `${k.flag} ${k.name} ${reason}: Big Mac price #${k.rank} of ${p.n} (${k.value}); GDP per capita #${kw.rank} of ${w.n}; inflation #${ki.rank} of ${i.n} (${ki.value})`,
    focus: rows.flatMap((row) => [`row-${row.key}`, `${row.key}-${reader}`]) });
  return { title: `Why is a Big Mac so expensive in ${lead.name}?`, rows: reason || named ? rows : withoutMark(rows, reader), steps, lead, reader: reason ? k : undefined };
}
