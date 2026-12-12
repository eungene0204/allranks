import { ranked } from "./format.ts";
import { countryInText, headlineValue, isOrdinal, nameInText, type Insight } from "./insight-engine.ts";
import { topic } from "./question-topics.ts";
import { classifySemantics } from "./semantics.ts";
import type { Ranking } from "./types";

// The opening screen of a ranking page (FR-182): each part has one job, so nothing is read twice.
//   title     the question the list answers (hand-written, src/lib/question-topics.ts), or the list's own name
//   key data  the entries the main finding is about with their values, and its number ("3.8×") with what it measures
//   chart     every entry
// The conclusion sentence (rankingStory().text) is the headline of posters, cards and posts. Here it appears only when the
// finding has no number of its own to show. Pure; checked by scripts/insights-check.mts.

export type OpeningRow = { rank: number; name: string; flag: string; /** Absent where the value is only a position. */ value?: string };
export type Opening = {
  title: string;
  /** The ranking's own title, above a question. */
  kicker?: string;
  rows: OpeningRow[];
  figure?: { value: string; caption: string };
  sentence?: string;
  /** What the first three hold together, when the number shown is #1's own share. */
  aside?: string;
};

/** Findings about how a list is made up: their rows are the top three, not one example entry. */
const COMPOSITION = new Set(["ordinal", "country-concentration", "creator-concentration", "era-concentration"]);

/** What the big number measures, read right after it. The rows beside it already carry the names and values. */
function caption(r: Ranking, best: Insight, figure: NonNullable<Insight["figure"]>): string {
  const all = ranked(r);
  if (best.kind === "spread") {
    const { priced } = classifySemantics(r);
    const [hi, lo] = best.focus.map((name) => all.find((x) => x.name === name));
    return priced && hi && lo ? `as much for ${priced[0].toLowerCase()}${priced.slice(1)} in ${nameInText(hi, r)} as in ${nameInText(lo, r)}` : "between the highest and the lowest";
  }
  if (best.kind === "leader-gap") return "between #1 and the runner-up";
  if (best.kind === "median-multiple") return "between #1 and the median";
  // "6 of 10" → "at the top of the list are in Europe".
  const place = /^(?:top 10|highest values|lowest values) (in|from) (.+)$/.exec(figure.caption);
  if (place) return `at the top of the list are ${place[1]} ${countryInText(place[2])}`;
  // Too many share first place to list: say the value they share.
  if (best.kind === "shared-top" && !best.focus.length) return `${figure.caption}, ${headlineValue(r, all[0].value)}`;
  return figure.caption;
}

/** `chartStatesFigure`: the chart right below already opens with this number in large type (the waffle's share). */
export function rankingOpening(r: Ranking, insights: Insight[], chartStatesFigure = false): Opening {
  const [best] = insights;
  const all = ranked(r);
  const ask = all[1]?.rank === 1 ? undefined : topic(r.id)?.ask; // a shared #1 does not answer "which country"
  const head = ask ? { title: ask, kicker: r.title } : { title: r.title };
  if (!best) return { ...head, rows: [] };
  const composition = COMPOSITION.has(best.kind);
  // Without a number the sentence carries the names and values itself, so rows would repeat it.
  if (!best.figure && !composition) return { ...head, rows: [], sentence: best.text };
  const shown = composition ? all.slice(0, 3) : best.focus.slice(0, 3).flatMap((name) => all.find((x) => x.name === name) ?? []);
  const rows = shown.map((x) => ({ rank: x.rank, name: x.name, flag: x.flag, ...(isOrdinal(r) ? {} : { value: headlineValue(r, x.value) }) }));
  // One entry holding 30% or more on its own is the more striking number; the three together follow in words (FR-187).
  const own = best.kind === "concentration" ? insights.find((i) => i.kind === "leader-share") : undefined;
  if (own?.figure) return { ...head, rows, figure: { value: own.figure.value, caption: `${own.figure.caption} alone` },
    ...(chartStatesFigure ? {} : { aside: `Together, the top three hold ${best.figure!.value}` }) };
  return { ...head, rows, ...(best.figure && !chartStatesFigure ? { figure: { value: best.figure.value, caption: caption(r, best, best.figure) } } : {}) };
}
