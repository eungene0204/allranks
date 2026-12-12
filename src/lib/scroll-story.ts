import type { Ranking } from "./types";
import { flagEmoji, formatValue, ranked } from "./format.ts";
import { countryValues } from "./ranking-correlations.ts";
import { measureLabel as rawLabel } from "./cross-insights.ts";
import { UNCOMPARABLE, type NarrativeEdge, type NarrativeEdgeType } from "./narrative-graph.ts";
import { classifySemantics } from "./semantics.ts";
import { isPopularRanking } from "./home-rankings.ts";
import { NOUNS, RANKING_STORIES, type StorySpec } from "./ranking-stories.ts";
import { countryInText, possessive } from "./insight-engine.ts";
import { CLEAR_LEAN, readerRows, upperHalf, type ReaderTables } from "./theme-stories.ts";

// Scroll stories (FR-175): one discovery per scroll, each step ending on the reader's likely question, which the next step
// answers. The chart is a stack of rank strips (src/components/ScrollStory.tsx); each step reveals one row or one country.
// The home page tells a hand-shaped one (src/lib/price-story.ts); a ranking page builds its own here, from its data:
//   1. #1 and its value → 2. how far ahead (× the last place, or #2) → 3. a related list #1 also leads (top 10)
//   → 4. the twist: a list where #1 sits in the bottom half → 5. why both can be true (when the link names the difference)
//   → 6. the reader's own country on the same lists → 7. how the lists line up across every country.
// About 44 well-known rankings have hand-picked turns (src/lib/ranking-stories.ts, FR-180); the rest use their story edges.
// Steps 3 and 4 come from the ranking's story edges (src/lib/narrative-graph.ts); a ranking with neither gets no story.
// No sentence is invented: every rank and value is read from the rows, every "why" from the edge's own reason.
// Pure (no server-only imports) so scripts can recompute it.

export type StoryMark = { code: string; name: string; flag: string; rank: number; value: string };
export type StoryRow = {
  /** Names the row's [data-name] groups: `row-<key>`, `<key>-<country code>`. */
  key: string; id: string; title: string; label: string; period: string; n: number;
  /** Every listed country's displayed rank, for the grey ticks. */
  ranks: number[];
  /** Named countries on this row, by code. */
  marks: Record<string, StoryMark>;
  /** A short annotation shown at the row's right when a step focuses "note". */
  note?: string;
};
export type StoryStep = { text: string; ask?: string; focus: string[]; figure?: { value: string; caption: string; label: string };
  /** The step shows the reader's own country (ScrollStoryData.tables). */
  yours?: true;
  /** "k of n" bars against the halfway mark: the closing step. */
  bars?: { id: string; label: string; k: number; n: number }[] };
export type ScrollStoryData = {
  title: string; rows: StoryRow[]; steps: StoryStep[];
  lead: StoryMark;
  /** South Korea, only when the story has a step about it (the home page's story). */
  reader?: StoryMark;
  /** Every country's places on the story's lists, for the reader's step. */
  tables?: ReaderTables;
};

/** The country a closing step may add, when its own places are worth a step. */
export const STORY_READER = "KR";

type Name = (code: string) => string | undefined;
const period = (r: Ranking) => String(r.asOf ?? r.year);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** A country as a sentence's subject ("The United States") and inside one ("the United States"). */
const The = (m: { name: string }) => cap(countryInText(m.name));
const the = (m: { name: string }) => countryInText(m.name);
/** The measure's name in a sentence, with the title's acronyms kept ("GNI, Atlas method", not "gni, atlas method"). */
function measureLabel(r: Ranking): string {
  const acronyms = new Map((r.title.match(/\b[A-Z][A-Z0-9&]+\b/g) ?? []).map((w) => [w.toLowerCase(), w]));
  return rawLabel(r).replace(/[a-z][a-z0-9&]+/g, (w) => acronyms.get(w) ?? w)
    // Database word order → a phrase: "population, female" → "population (women)", "industry , value added" → "industry value added".
    .replace(/,\s*female$/, " (women)").replace(/,\s*male$/, " (men)").replace(/,\s*total$/, "").replace(/\s*,\s*value added/, " value added");
}
/** A name that reads inside a sentence: short, and not a database path ("Projection: … . Female"). */
const readable = (r: Ranking) => { const l = measureLabel(r); return l.length <= 48 && !/[:—]|\. |\s-\s/.test(l); };
/** A quantity whose order across countries means something: no index level, projection, yes/no list or local currency. */
const measurable = (r: Ranking) => !/=\s*100|base year/i.test(r.unit) && !UNCOMPARABLE.has(classifySemantics(r).type);
/** What a measure is about once its basis (per person, total, units, sex) is removed, to confirm a change of basis. */
const subject = (r: Ranking) => r.title.toLowerCase().replace(/\(.*?\)|\bper (?:capita|person)\b|\btotal\b|\bcountries\b|[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
/** A worldwide total that lacks its likely leaders: "#1" there is only the largest country that reported. */
const missingGiants = (r: Ranking) => !classifySemantics(r).ratio && r.items.length >= 100 && ["US", "CN"].some((c) => !r.items.some((i) => i.country === c))
  && ["economic-output", "money-flow", "investment-flow", "wealth", "market-valuation", "population", "count"].includes(classifySemantics(r).type);
/** A place held by more than three countries (zeros, yes/no values) is not a place to name. */
const crowdedPlace = (ranks: number[], rank: number) => ranks.filter((x) => x === rank).length > 3;
const countries = (r: Ranking) => ranked(r).filter((e) => e.country);

/** A strip for `r` with the given countries marked (those listed in it); undefined when `r` lists no countries. */
export function storyRow(r: Ranking, key: string, label: string, codes: string[], name: Name, note?: string): StoryRow {
  const list = countries(r);
  const marks: Record<string, StoryMark> = {};
  for (const c of codes) {
    const e = list.find((x) => x.country === c);
    if (e) marks[c] = { code: c, name: name(c) ?? e.name, flag: flagEmoji(c), rank: e.rank, value: formatValue(r, e.value) };
  }
  return { key, id: r.id, title: r.title, label, period: period(r), n: list.length, ranks: list.map((e) => e.rank), marks, note };
}

/**
 * Why a country deserves the closing step, or undefined when it does not: it is in the top 10 of the story's own list, or
 * its places on the story's lists are at least half a list apart. A middling place everywhere is no discovery.
 */
export function readerReason(rows: StoryRow[], code: string): string | undefined {
  const own = rows[0].marks[code];
  if (!own || crowdedPlace(rows[0].ranks, own.rank)) return undefined;
  if (own.rank <= 10) return "makes the top 10 here";
  const at = rows.flatMap((row) => row.marks[code] && !crowdedPlace(row.ranks, row.marks[code].rank) ? [(row.marks[code].rank - 1) / Math.max(row.n - 1, 1)] : []);
  return Math.max(...at) - Math.min(...at) >= 0.5 ? "sits at very different places" : undefined;
}

/** The rows without a country's dot, for a story that has no step about it. */
export const withoutMark = (rows: StoryRow[], code: string): StoryRow[] => rows.map((row) => ({
  ...row, marks: Object.fromEntries(Object.entries(row.marks).filter(([c]) => c !== code)),
}));

/** "3.8×", "12×": a ratio between two positive values. */
export const times = (x: number) => `${x >= 10 ? Math.round(x).toLocaleString("en-US") : x.toFixed(1)}×`;

// Preferred edge types for each step: a "related" list should explain (a context or a change of basis), a twist should
// read the subject another way (level vs change, size vs per person). Lower index = preferred.
const RELATED_ORDER: NarrativeEdgeType[] = ["CONTEXTUALIZES", "CORRELATES", "NORMALIZES", "COMPLEMENTS", "RANK_REVERSAL", "CONTRASTS"];
const TWIST_ORDER: NarrativeEdgeType[] = ["CONTRASTS", "RANK_REVERSAL", "NORMALIZES", "CONTEXTUALIZES", "COMPLEMENTS", "CORRELATES"];
/** Edge types that link two measures by a stated concept, not only by a shared order. */
const CONCEPTUAL: NarrativeEdgeType[] = ["CONTEXTUALIZES", "NORMALIZES", "CONTRASTS", "RANK_REVERSAL"];
/** Edges whose reason says what differs between the two measures, so it can close the twist. */
const EXPLAINS: NarrativeEdgeType[] = ["CONTRASTS", "RANK_REVERSAL", "NORMALIZES"];

/** The edge's reason as a clause: a curated pair's question without the statistics ("Total size vs output per person"). */
const reasonClause = (e: NarrativeEdge) => e.reason.replace(/:\s*the two orders agree only weakly.*$/, "").replace(/\s*\(ρ = .*\)$/, "").trim();

/** The gap: × the last place when both are positive and the ratio is readable, else × #2, else the two values. */
function gapStep(r: Ranking, row0: StoryRow, name: Name): { code: string; step: (lead: StoryMark) => StoryStep; mark: StoryMark; big: boolean } {
  const list = countries(r), top = list[0], last = list.at(-1)!, second = list[1], n = row0.n;
  const hi = (a: number, b: number) => (r.order === "asc" ? b / a : a / b);
  // A list with negative values (growth, governance estimates) has no true zero, so "×" says nothing: print the two values.
  const ratioScale = list.every((e) => e.value >= 0);
  const useLast = ratioScale && last.value > 0 && top.value > 0 && list.at(-2)?.value !== last.value && hi(top.value, last.value) <= 1000 && hi(top.value, last.value) >= 1.5;
  const other = useLast ? last : second;
  const ratio = ratioScale && other.value > 0 && top.value > 0 ? hi(top.value, other.value) : undefined;
  const o = storyRow(r, "r0", "", [other.country], name).marks[other.country];
  return { code: other.country, mark: o, big: ratio !== undefined && ratio >= 1.5, step: (lead) => ({
    text: useLast
      ? r.order === "asc"
        ? `${o.flag} ${the(o)}, last of the ${n}, is at ${o.value}: ${times(ratio!)} ${possessive(the(lead))} figure`
        : `That is ${times(ratio!)} ${o.flag} ${the(o)} (${o.value}), last of the ${n}`
      : ratio !== undefined && ratio >= 1.1
        ? `${r.order === "asc" ? `#2 ${o.flag} ${the(o)} is at ${o.value}, ${times(ratio)} ${possessive(the(lead))} figure` : `That is ${times(ratio)} #2 ${o.flag} ${the(o)} (${o.value})`}`
        : ratio !== undefined ? `#2 ${o.flag} ${the(o)} is close behind at ${o.value}` : `#2 ${o.flag} ${the(o)} is at ${o.value}`,
    focus: ["row-r0", `r0-${lead.code}`, `r0-${o.code}`],
    figure: ratio !== undefined && ratio >= 1.1 ? { value: times(ratio), caption: o.name, label: `vs ${useLast ? "last place" : "#2"}` } : { value: "#2", caption: o.name, label: o.name },
  }) };
}

const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);

/** What a story has already answered, for the questions that follow it: each named country on each list, and the reader's. */
export const storyAnswers = (s: ScrollStoryData | undefined): { table: string; country: string }[] => s?.rows.flatMap((row) =>
  [...new Set([...Object.keys(row.marks), ...(s.tables ? [STORY_READER] : [])])].map((country) => ({ table: row.id, country }))) ?? [];

/** The two closing steps of a ranking's story: the reader's country on its lists, then how those lists line up with this one. */
function closing(lists: { r: Ranking; row: StoryRow; noun: string }[], name: Name): { steps: StoryStep[]; tables?: ReaderTables } {
  const [own, ...rest] = lists;
  // Every dot of the story stays lit: these steps look back over all of it.
  const rows = lists.flatMap((l) => [`row-${l.row.key}`, ...Object.keys(l.row.marks).map((c) => `${l.row.key}-${c}`)]);
  const bars = rest.map((l) => ({ id: l.r.id, label: l.row.label, noun: l.noun, ...upperHalf(own.r, l.r) })).filter((b) => b.n >= 10);
  const lean = (b: { k: number; n: number }) => (b.k / b.n >= 0.5 + CLEAR_LEAN ? "up" : b.k / b.n <= 0.5 - CLEAR_LEAN ? "down" : "flat");
  const of = (x: string) => bars.filter((b) => lean(b) === x).map((b) => b.noun);
  const up = of("up"), down = of("down"), flat = of("flat");
  const leaning = [up.length ? `high on ${and(up)}` : "", down.length ? `low on ${and(down)}` : ""].filter(Boolean).join(" but ");
  const text = leaning
    ? `Across all countries, those high on ${own.noun} tend to be ${leaning}${flat.length ? `; there is no clear link with ${and(flat)}` : ""}`
    : `Across all countries, being high on ${own.noun} says little about ${and(flat)}`;
  const tables = readerRows(lists.map((l) => ({ ranking: l.r, label: l.row.label, n: l.row.n })), name, 2);
  return { tables, steps: [
    { text: "Pick a country to see its place on each of these lists", ask: bars.length ? "Is there a pattern across all countries?" : undefined, focus: rows, yours: true },
    ...(bars.length ? [{ text, focus: rows, bars: bars.map(({ id, label, k, n }) => ({ id, label, k, n })) }] : []),
  ] };
}

/** A hand-picked story (RANKING_STORIES), without the turns the data no longer support; undefined when no surprise is left. */
function pickedStory(r: Ranking, spec: StorySpec, byId: Map<string, Ranking>, name: Name): ScrollStoryData | undefined {
  const list = countries(r), top = list[0];
  if (!top || list.length < 20 || list[1]?.rank === 1) return undefined;
  const L = top.country;
  const at = (id: string, code: string) => { const o = byId.get(id), l = o && countries(o); const e = l?.find((x) => x.country === code); return e && !crowdedPlace(l!.map((x) => x.rank), e.rank) ? { rank: e.rank, n: l!.length } : undefined; };
  /** A surprise must be a real one: in the first ninth of the list, or past #20 and out of the first eighth. */
  const holds = (t: { to: string; up?: true } | undefined, code: string) => { const p = t && at(t.to, code); return Boolean(p && (t!.up ? p.rank <= p.n / 9 : p.rank > 20 && p.rank > p.n / 8)); };
  const first = spec.also && at(spec.also.to, L);
  const also = first && first.rank <= Math.max(10, first.n / 10) ? spec.also : undefined;
  const twist = holds(spec.twist, L) ? spec.twist : undefined;
  const o = spec.other;
  const other = o && o.country !== L && list.some((e) => e.country === o.country && e.rank <= 10) && holds(o, o.country) ? o : undefined;
  if (!twist && !other) return undefined;

  const noun = NOUNS[r.id];
  const ids = [...new Set([also?.to, twist?.to, other?.to].filter((x) => x !== undefined))];
  const gap = gapStep(r, { n: list.length } as StoryRow, name);
  const key = (id: string) => `r${ids.indexOf(id) + 1}`;
  const label = (x: Ranking) => cap(NOUNS[x.id].replace(/^the (?=share|number|overall|rule|innovation|military)/, ""));
  const row0 = storyRow(r, "r0", label(r), [L, ...(gap.code !== other?.country ? [gap.code] : []), ...(other ? [other.country] : [])], name);
  const rows = [row0, ...ids.map((id) => storyRow(byId.get(id)!, key(id), label(byId.get(id)!), [...(id === also?.to || id === twist?.to ? [L] : []), ...(id === other?.to ? [other!.country] : [])], name))];
  const mark = (id: string, code: string) => rows.find((x) => x.id === id)!.marks[code];
  const n = (id: string) => rows.find((x) => x.id === id)!.n;
  const lead = row0.marks[L];
  const down = (rank: number, of: number) => (rank > of / 2 ? `down at #${rank}` : `only #${rank}`);
  const steps: StoryStep[] = [];
  const shown = ["row-r0", `r0-${L}`];
  const add = (step: StoryStep, ask: string) => { steps[steps.length - 1].ask = ask; steps.push(step); };
  steps.push({ text: `${lead.flag} ${The(lead)} is #1 of ${row0.n} for ${noun}: ${lead.value}`, focus: [...shown], figure: { value: "#1", caption: `of ${row0.n}`, label: `of ${row0.n} countries` } });
  add(gap.step(lead), "How far ahead is that?");
  if (also) {
    const m = mark(also.to, L);
    shown.push(`row-${key(also.to)}`, `${key(also.to)}-${L}`);
    add({ text: `${The(lead)} is also #${m.rank} of ${n(also.to)} for ${NOUNS[also.to]} (${m.value})`, focus: [...shown],
      figure: { value: `#${m.rank}`, caption: NOUNS[also.to], label: NOUNS[also.to] } }, also.ask);
  }
  if (twist) {
    const m = mark(twist.to, L);
    shown.push(`row-${key(twist.to)}`, `${key(twist.to)}-${L}`);
    add({ text: `${twist.up ? `Yet it is also #${m.rank}` : `Yet it is ${down(m.rank, n(twist.to))}`} of ${n(twist.to)} for ${NOUNS[twist.to]} (${m.value}). ${twist.why}`, focus: [...shown],
      figure: { value: `#${m.rank}`, caption: NOUNS[twist.to], label: NOUNS[twist.to] } }, twist.ask);
  }
  if (other) {
    const here = row0.marks[other.country], m = mark(other.to, other.country);
    add({ text: `${m.flag} ${The(m)} is #${here.rank} for ${noun}, ${other.up ? `and #${m.rank}` : `but ${down(m.rank, n(other.to))}`} of ${n(other.to)} for ${NOUNS[other.to]} (${m.value}). ${other.why}`,
      focus: [...new Set([...shown, `row-${key(other.to)}`, `r0-${other.country}`, `${key(other.to)}-${other.country}`])],
      figure: { value: `#${m.rank}`, caption: m.name, label: m.name } }, spec.twist && !twist ? "Does that hold for others near the top?" : other.ask);
  }
  const end = closing(rows.map((row) => ({ r: byId.get(row.id)!, row, noun: NOUNS[row.id] })), name);
  steps[steps.length - 1].ask = "Where does your country land?";
  const turn = twist ? mark(twist.to, L) : mark(other!.to, other!.country);
  const title = twist
    ? `${The(lead)} is #1 for ${noun}. So why is it${twist.up ? " also" : ""} #${turn.rank} for ${NOUNS[twist.to]}?`
    : `${The(turn)} is #${row0.marks[other!.country].rank} for ${noun}. So why is it #${turn.rank} for ${NOUNS[other!.to]}?`;
  return { title, rows, steps: [...steps, ...end.steps], lead, tables: end.tables };
}

/**
 * The scroll story for one ranking, or undefined when it has too little to tell: no single #1 country, or neither a related
 * list the #1 also leads nor a twist. `edges` are the ranking's story edges over the published rankings.
 */
export function rankingScrollStory(r: Ranking, edges: NarrativeEdge[], name: Name, rankings: Ranking[]): ScrollStoryData | undefined {
  const spec = Object.hasOwn(RANKING_STORIES, r.id) ? RANKING_STORIES[r.id] : undefined;
  const picked = spec && pickedStory(r, spec, new Map([r.id, ...Object.keys(NOUNS)].flatMap((id) => { const x = rankings.find((y) => y.id === id); return x ? [[id, x] as const] : []; })), name);
  if (picked) return picked;
  if (r.scope || !countryValues(r) || !measurable(r) || !readable(r) || missingGiants(r)) return undefined;
  const list = countries(r);
  const top = list[0];
  // A shared #1 has no single country to name.
  if (!top || list.length < 20 || list[1]?.rank === 1) return undefined;
  const L = top.country, reader = STORY_READER;
  const leaderRank = (o: Ranking) => countries(o).find((e) => e.country === L);

  // Candidates: other country lists where #1 is listed — a well-known (popular) list, or one the edge links by a stated
  // concept (a context, a change of basis, a contrast). Not: another period of this list, a sibling series of the same
  // subject ("female unemployment"), a statistical look-alike (a database series the reader has never heard of), an index
  // level whose order across countries means nothing ("2010 = 100"), a place shared by more than three (yes/no lists) or a label too long to read.
  const usable = edges.filter((e) => {
    if (e.type === "TEMPORAL_CHANGE" || e.to.scope || !countryValues(e.to) || !(isPopularRanking(e.to.id) || CONCEPTUAL.includes(e.type))) return false;
    if (!measurable(e.to) || !readable(e.to) || Math.abs(e.to.year - r.year) > 3) return false;
    // "Also about …" only means the titles share a word: enough between two hand-picked lists, not for a database series.
    // "Same industry" ties space launches to broadband speed: never enough.
    if (e.reason.startsWith("Same industry") || missingGiants(e.to)) return false;
    if (e.reason.startsWith("Also about") && !isPopularRanking(r.id)) return false;
    // A rule-made change of basis must be the same subject; curated pairs ("… vs …") already are.
    if (e.type === "NORMALIZES" && !/\bvs\b/.test(e.reason) && subject(e.to) !== subject(r)) return false;
    const m = leaderRank(e.to), list = countries(e.to);
    return !!m && !crowdedPlace(list.map((x) => x.rank), m.rank);
  });
  const pick = (order: NarrativeEdgeType[], ok: (e: NarrativeEdge, rank: number, n: number) => boolean) => usable
    .filter((e) => order.includes(e.type) && ok(e, leaderRank(e.to)!.rank, countries(e.to).length))
    // Well-known lists first (a reader recognises "GDP per capita"), then the preferred edge type, then the edge's score.
    .sort((a, b) => Number(isPopularRanking(b.to.id)) - Number(isPopularRanking(a.to.id)) || order.indexOf(a.type) - order.indexOf(b.type) || b.score - a.score)[0];
  // Related: #1 here is also near the top there (top 10, and in the top tenth when the list is long).
  const related = pick(RELATED_ORDER, (e, rank, n) => rank <= Math.max(10, n / 10) && (e.basis?.rho ?? 1) > 0);
  // Twist: #1 sits in the bottom half of a list that usually runs the same way (ρ ≥ 0) — in an inverse pair a low place is
  // the pattern, not a surprise.
  const twist = pick(TWIST_ORDER, (e, rank, n) => e.to.id !== related?.to.id && rank > n / 2 && (e.basis?.rho ?? 0) >= 0);
  if (!related && !twist) return undefined;

  // Two measures that read the same ("military spending" as % of GDP and in dollars) each get their unit.
  const base0 = measureLabel(r);
  const lab = (o: Ranking) => { const l = measureLabel(o); return o.id !== r.id && l === base0 ? `${l} (${o.unit})` : l; };
  const same = [related, twist].some((e) => e && measureLabel(e.to) === base0);
  const label = same ? `${base0} (${r.unit})` : base0;
  const rl = related ? lab(related.to) : "", tl = twist ? lab(twist.to) : "";
  const gap = gapStep(r, { n: list.length } as StoryRow, name);
  const row0 = storyRow(r, "r0", cap(label), [L, gap.code, reader], name);
  const rows = [row0];
  const relRow = related && storyRow(related.to, "r1", cap(rl), [L, reader], name);
  const twRow = twist && storyRow(twist.to, "r2", cap(tl), [L, reader], name);
  if (relRow) rows.push(relRow);
  if (twRow) rows.push(twRow);

  const lead = row0.marks[L];
  const n = row0.n;
  const base = ["row-r0", `r0-${L}`];
  const steps: StoryStep[] = [];
  steps.push({ text: `${lead.flag} ${The(lead)} is #1 of ${n} for ${label}: ${lead.value}`,
    ask: "How far ahead is that?", focus: base, figure: { value: "#1", caption: `of ${n}`, label: `of ${n} countries` } });

  steps.push({ ...gap.step(lead), ask: related ? (gap.big ? "What sets it so far apart?" : "So what sets it apart?") : "So it leads everything?" });

  const shown = [...base];
  if (related && relRow) {
    const m = relRow.marks[L];
    shown.push("row-r1", `r1-${L}`);
    steps.push({ text: `${The(lead)} is also #${m.rank} of ${relRow.n} for ${rl} (${m.value}, ${relRow.period})`,
      ask: twist ? `So it’s all about ${rl}?` : "What about other countries?", focus: [...shown],
      figure: { value: `#${m.rank}`, caption: rl, label: rl } });
  }
  if (twist && twRow) {
    const m = twRow.marks[L];
    shown.push("row-r2", `r2-${L}`);
    steps.push({ text: `${related ? "Yet" : "But"} for ${tl} it is down at #${m.rank} of ${twRow.n} (${m.value}, ${twRow.period})`,
      ask: "Why the difference?", focus: [...shown], figure: { value: `#${m.rank}`, caption: tl, label: tl } });
    // Why both can be true: the edge's own reason, when it names what differs; otherwise the plain fact that they are two measures.
    steps.push({ text: EXPLAINS.includes(twist.type)
      ? `Two different questions — ${reasonClause(twist).replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase())}. Leading one does not mean leading the other`
      : `${cap(label)} and ${tl} are measured separately: a country can lead one and sit far down the other`,
      ask: "Ah — two different measures.", focus: [...shown] });
  }

  // Beyond the hand-picked lists, #1, its lead and one more list are too little for a story: it needs a twist, or lists far
  // enough apart for a reader's country to be worth placing on them (tested with South Korea).
  const reason = reader !== L && reader !== gap.code ? readerReason(rows, reader) : undefined;
  if (steps.length + (reason ? 1 : 0) < 4 && !isPopularRanking(r.id)) return undefined;
  const end = closing([{ r, row: row0, noun: label }, ...(related && relRow ? [{ r: related.to, row: relRow, noun: rl }] : []), ...(twist && twRow ? [{ r: twist.to, row: twRow, noun: tl }] : [])], name);
  steps[steps.length - 1].ask = "Where does your country land?";
  const title = twist && twRow
    ? `${The(lead)} leads ${label}. So why is it #${twRow.marks[L].rank} for ${tl}?`
    : `${The(lead)} leads ${label} — and #${relRow!.marks[L].rank} for ${rl}`;
  return { title, rows: reader === L || reader === gap.code ? rows : withoutMark(rows, reader), steps: [...steps, ...end.steps], lead, tables: end.tables };
}
