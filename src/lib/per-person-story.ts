import type { Ranking } from "./types";
import { flagEmoji, formatValue, ranked } from "./format.ts";
import { countryInText } from "./insight-engine.ts";
import { placesOf } from "./ranking-correlations.ts";
import { DERIVED, derivedFormat } from "./question-graph.ts";
import type { ReaderTables } from "./theme-stories.ts";

// The main story of a ranking whose order turns over once population is counted (FR-183): the leader on the total → "but what
// happens when we account for population?" → both places side by side → who moves to the top → the reader's country.
// The chart is a slope chart (src/components/PerPersonStory.tsx). Both columns are ranked inside one common sample, the
// countries with a population figure and at least MIN_PEOPLE, so a line never mixes positions from two lists of different
// length. Countries the floor leaves out that would otherwise lead are named in the story, not hidden.
// Chosen by hand: a ranking listed here tells this story in place of its scroll story (src/lib/ranking-stories.ts), which
// remains the fallback when the order no longer turns over. Pure; recomputed by scripts/ranking-stories-check.mts.

type Spec = { /** The division, with its unit, format and caveat (src/lib/question-graph.ts). */ derived: string; /** "the most {noun}" */ noun: string;
  /** The winner's figure as a clause ("{v}" = the value), and a figure standing alone in brackets. */ says: string; short: string };
export const PER_PERSON_STORIES: Record<string, Spec> = {
  millionaires: { derived: "calc-millionaires-share", noun: "millionaires", says: "its millionaires equal {v} of the population", short: "{v}" },
  billionaires: { derived: "calc-billionaires-per-person", noun: "billionaires", says: "it has {v} billionaires per million people", short: "{v} per million" },
};

/** In millions, the population ranking's unit. */
export const MIN_PEOPLE = 1;

export type FlipRow = { code: string; name: string; flag: string; /** Places within the common sample. */ total: number; per: number; totalValue: string; perValue: string };
export type PerPersonStory = {
  title: string;
  /** #1 on the total, and #1 per person. */
  leader: FlipRow; winner: FlipRow;
  /** The common sample, in the order of the total. */
  rows: FlipRow[];
  steps: { opening: string; question: string; method: string; both: string; result: string; /** The floor, and who it leaves out. */ floor: string };
  /** One sentence for Key Takeaways. */
  takeaway: string;
  /** Under the chart: what is compared. */
  sample: string;
  note: string;
  sources: { id: string; title: string; period: string }[];
  tables: ReaderTables;
  /** Places the story has answered, for the question trail. */
  answers: { table: string; country: string }[];
};

type Name = (code: string) => string | undefined;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);

export function perPersonStory(r: Ranking, population: Ranking | undefined, name: Name, reader = "KR"): PerPersonStory | undefined {
  const spec = Object.hasOwn(PER_PERSON_STORIES, r.id) ? PER_PERSON_STORIES[r.id] : undefined;
  const d = DERIVED.find((x) => x.id === spec?.derived);
  if (!spec || !d || !population || r.order !== "desc") return undefined;
  const people = new Map(population.items.map((i) => [i.country, i.value]));
  const all = ranked(r).flatMap((e) => (e.country ? [{ code: e.country, value: e.value, people: people.get(e.country) ?? 0 }] : []));
  const per = (x: { value: number; people: number }) => (x.value / x.people) * d.scale;
  const sample = all.filter((x) => x.people >= MIN_PEOPLE);
  if (sample.length < 20) return undefined;

  const format = derivedFormat(d);
  const totals = placesOf(sample.map((x) => x.value)), pers = placesOf(sample.map(per));
  const label = (code: string) => name(code) ?? code;
  const rows: FlipRow[] = sample.map((x, i) => ({ code: x.code, name: label(x.code), flag: flagEmoji(x.code), total: totals[i], per: pers[i], totalValue: formatValue(r, x.value), perValue: format(per(x)) }));
  const leaders = rows.filter((x) => x.total === 1), winners = rows.filter((x) => x.per === 1);
  const [leader] = leaders, [winner] = winners;
  // One clear #1 on each side, two different countries, and the sample's #1 is the full table's #1.
  if (leaders.length !== 1 || winners.length !== 1 || leader.code === winner.code || all[0].code !== leader.code) return undefined;

  const the = (x: { name: string }) => countryInText(x.name);
  const best = per(sample[rows.indexOf(winner)]);
  const ahead = all.filter((x) => x.people > 0 && x.people < MIN_PEOPLE && per(x) > best).sort((a, b) => per(b) - per(a));
  const unknown = all.filter((x) => !x.people);
  const n = rows.length;
  const floor = `Only countries with at least one million people are ranked here.${ahead.length
    ? ` Smaller ${and(ahead.map((x) => `${label(x.code)} (${Math.round(x.people * 1000).toLocaleString("en-US")},000 people, ${spec.short.replace("{v}", format(per(x)))})`))} would rank higher still.` : ""}`;
  return {
    title: `${cap(the(leader))} has the most ${spec.noun}. Does it still lead for its size?`,
    leader, winner, rows,
    steps: {
      opening: `${leader.flag} ${cap(the(leader))} has more ${spec.noun} than any other country: ${leader.totalValue}`,
      question: "But what happens when we account for population?",
      method: `Divide each country’s ${spec.noun} by the number of people living there, and the same ${n} countries line up again.`,
      both: `The same ${n} countries, ranked two ways`,
      result: `${winner.flag} ${cap(the(winner))} moves to the top: ${spec.says.replace("{v}", winner.perValue)}, against ${leader.perValue} in ${the(leader)}`,
      floor,
    },
    takeaway: `Relative to population, ${the(winner)} leads the ${n} countries with at least one million people, and ${the(leader)} is #${leader.per}`,
    sample: `Both sides rank the same ${n} countries: those on this list with at least one million people${unknown.length ? ` (${and(unknown.map((x) => label(x.code)))} ${unknown.length > 1 ? "have" : "has"} no figure in the population table)` : ""}. Tied countries share a place.`,
    note: d.note,
    sources: [r, population].map((x) => ({ id: x.id, title: x.title, period: String(x.asOf ?? x.year) })),
    tables: {
      cols: [{ id: r.id, label: `Number of ${spec.noun}`, n }, { id: d.id, label: `${cap(spec.noun)} relative to population`, n }],
      rows: rows.map((x) => ({ code: x.code, name: x.name, flag: x.flag, cells: [{ rank: x.total, value: x.totalValue }, { rank: x.per, value: x.perValue }] })).sort((a, b) => a.name.localeCompare(b.name)),
    },
    // The smaller countries too: the trail's own division has no population floor, and the story has already named its #1.
    answers: [r.id, d.id].flatMap((table) => [leader.code, winner.code, reader, ...ahead.map((x) => x.code)].map((country) => ({ table, country }))),
  };
}
