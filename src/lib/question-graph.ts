import type { Ranking } from "./types";
import { flagEmoji, formatValue, ranked } from "./format.ts";
import { allowsMultiple, countryInText } from "./insight-engine.ts";
import { isCountryList } from "./entity.ts";
import { narrativeEdges, NARRATIVE_LABEL, questionLabel, UNCOMPARABLE } from "./narrative-graph.ts";
import { classifySemantics, LOW_CONFIDENCE } from "./semantics.ts";
import { topic } from "./question-topics.ts";
import { pickQuestions, stateKey } from "./question-pick.ts";

// Question graph (FR-177): every answer raises the next question. A state is "this ranking, about this country"; its options are
// the questions a reader could ask next, each already carrying its answer, so the page answers in place:
//   edge      the same country on a related ranking   "Are prices rising fast in Switzerland too?"
//   compare   the reader's country on this ranking    "How does South Korea compare?"
//   leader    who is #1 here, when it is another one  "Which country has the highest inflation?"
//   derived   two rankings divided into a new one     "Where does a Big Mac take the biggest bite out of income?"
//   lead      the question this list's own answer raises   "Which big oil producer has the greenest electricity?"
// Following one moves to a new state, which has options of its own. The hand-written part (which subjects lead to which, and in
// what words) is src/lib/question-topics.ts; rankings without a topic use the computed edges of src/lib/narrative-graph.ts.
// Every rank and value is read from data/rankings; derived tables are computed here and say so. Pure: recomputed by
// scripts/question-graph-check.mts.

export type QuestionKind = "edge" | "compare" | "leader" | "derived" | "lead";
export type QuestionMark = { code: string; name: string; flag: string; rank: number; value: string };
export type QuestionOption = {
  /** Same key = same question: a trail never asks one twice. */
  key: string;
  kind: QuestionKind;
  tag: string;
  question: string;
  /** The answer in one or two sentences, then what the figure is (and is not). */
  answer: string;
  note?: string;
  /** Positions drawn on the rank strip: the answer's country first. */
  marks: QuestionMark[];
  n: number;
  unit: string;
  /** Where the numbers are: one ranking page, or the two a derived figure divides. */
  sources: { id: string; title: string; period: string }[];
  /** The state this answer leads to. */
  next: { table: string; country: string };
};
export type QuestionTrailData = { /** What the page has already shown, as a statement: the trail starts from it and never asks it again. */ known: string; mark: QuestionMark; n: number; start: QuestionOption["next"];
  /** States the page has already answered; the trail never asks them. */
  told: string[];
  /** The questions the first step offers; later steps ask /api/questions/<table>/<country>. */
  options: QuestionOption[] };

/** The country a comparison uses until the reader pins one. */
export const DEFAULT_READER = "KR";
const DERIVED_PREFIX = "calc-";

type Name = (code: string) => string | undefined;
type Row = { country: string; rank: number; value: number };
type Table = { id: string; rows: Row[]; at: Map<string, Row>; format: (v: number) => string; unit: string; sources: QuestionOption["sources"]; multiple: boolean };

// ── Derived questions ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Derived = {
  id: string; a: string; b: string;
  /** a ÷ b × scale, or b ÷ a × scale when `invert`. `scale` brings the two stored units to the printed one. */
  scale: number; invert?: true;
  prefix?: string; suffix?: string; decimals: number; unit: string;
  tag: string; question: string;
  /** "{c} … {v}": what the winning figure says. */
  says: string; note: string;
  to: string[];
};

/** Figures per person rank only countries of at least this many million people: one laureate or billionaire is enough to put a
 *  microstate first. The same floor as the per-person stories (src/lib/per-person-story.ts). */
export const MIN_PEOPLE = 1;

export const DERIVED: Derived[] = [
  { id: "calc-big-mac-bite", a: "big-mac", b: "gdp-per-capita", scale: 365, decimals: 2, unit: "days of GDP per person for one Big Mac",
    tag: "Price ÷ income", question: "Where does a Big Mac take the biggest bite out of income?", says: "In {c}, one Big Mac equals {v} days of GDP per person",
    note: "GDP per person is output, not take-home pay, so this is not working time.", to: ["household-spending-per-capita-ppp", "happiness", "gasoline"] },
  { id: "calc-gasoline-per-income", a: "gasoline", b: "gdp-per-capita", invert: true, scale: 1, decimals: 0, unit: "liters per year of GDP per person",
    tag: "Price ÷ income", question: "Where is gasoline cheapest next to income?", says: "In {c}, a year of GDP per person equals {v} liters of gasoline",
    note: "GDP per person is output, not take-home pay. Pump prices include taxes and subsidies.", to: ["oil-production", "ev-market-share", "big-mac"] },
  { id: "calc-billionaires-per-person", a: "billionaires", b: "population", scale: 1, decimals: 2, unit: "billionaires per million people",
    tag: "Per person", question: "Which country has the most billionaires for its size?", says: "{c} has {v} billionaires per million people",
    note: "A single billionaire would put a very small country near the top, so those are left out.", to: ["gdp-per-capita", "stock-market-cap-gdp", "happiness"] },
  { id: "calc-millionaires-share", a: "millionaires", b: "population", scale: 100, suffix: "%", decimals: 1, unit: "% of the population",
    tag: "Per person", question: "Where is the biggest share of people a millionaire?", says: "{c} counts {v} of its population as millionaires",
    note: "Millionaires are counted in US dollars of wealth, home values included; the population counts children too.", to: ["gdp-per-capita", "big-mac", "happiness"] },
  { id: "calc-nobel-per-person", a: "nobel-laureates", b: "population", scale: 10, decimals: 1, unit: "laureates per 10 million people",
    tag: "Per person", question: "Which country has the most Nobel laureates for its size?", says: "{c} has {v} laureates per 10 million people",
    note: "Laureates are counted since 1901 and divided by today’s population.", to: ["math-scores", "global-innovation-index", "gdp-per-capita"] },
  { id: "calc-oil-per-person", a: "oil-production", b: "population", scale: 1000, decimals: 0, unit: "barrels a day per 1,000 people",
    tag: "Per person", question: "Which country pumps the most oil per person?", says: "{c} pumps {v} barrels a day for every 1,000 people",
    note: "Production, not consumption: much of it is exported.", to: ["gdp-per-capita", "gasoline", "fuel-export-share"] },
  { id: "calc-military-per-person", a: "military-spending-total", b: "population", scale: 1000, prefix: "$", decimals: 0, unit: "USD per person",
    tag: "Per person", question: "Which country spends the most on its military per person?", says: "{c} spends {v} per person",
    note: "Dollars at market exchange rates: the same amount pays for more where wages are lower.", to: ["military-spending", "arms-imports", "gdp-per-capita"] },
  { id: "calc-refugees-per-person", a: "refugees-hosted", b: "population", scale: 0.001, decimals: 1, unit: "refugees per 1,000 people",
    tag: "Per person", question: "Which country hosts the most refugees for its size?", says: "{c} hosts {v} refugees per 1,000 people",
    note: "Refugees registered in the country, divided by its population.", to: ["gdp-per-capita", "net-migration", "population"] },
];
const derivedById = new Map(DERIVED.map((d) => [d.id, d]));

// ── Tables ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const period = (r: Ranking) => String(r.asOf ?? r.year);
const source = (r: Ranking) => ({ id: r.id, title: r.title, period: period(r) });
const indexed = (rows: Row[]) => new Map(rows.map((x) => [x.country, x]));

function rankingTable(r: Ranking): Table | undefined {
  if (r.scope || !isCountryList(r) || r.items.length < 10) return undefined;
  const rows = ranked(r).filter((e) => e.country).map((e) => ({ country: e.country, rank: e.rank, value: e.value }));
  return { id: r.id, rows, at: indexed(rows), format: (v) => formatValue(r, v), unit: topic(r.id)?.unit ?? r.unit, sources: [source(r)], multiple: allowsMultiple(r) };
}

/** Prints a derived figure: "10.4%", "$2,900". */
export function derivedFormat(d: Derived): (v: number) => string {
  const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: d.decimals, maximumFractionDigits: d.decimals });
  return (v) => `${d.prefix ?? ""}${fmt.format(v)}${d.suffix ?? ""}`;
}

function derivedTable(d: Derived, byId: Map<string, Ranking>): Table | undefined {
  const a = byId.get(d.a), b = byId.get(d.b);
  if (!a || !b) return undefined;
  const of = (r: Ranking) => new Map(r.items.flatMap((i) => (i.country && i.value > 0 ? [[i.country, i.value] as const] : [])));
  const va = of(a), vb = of(b);
  const raw = [...va].flatMap(([country, v]) => ((vb.get(country) ?? 0) >= (d.b === "population" ? MIN_PEOPLE : Number.MIN_VALUE) ? [{ country, value: (d.invert ? vb.get(country)! / v : v / vb.get(country)!) * d.scale }] : []))
    .sort((x, y) => y.value - x.value);
  if (raw.length < 10) return undefined;
  const rows = raw.map((x) => ({ ...x, rank: raw.findIndex((y) => y.value === x.value) + 1 }));
  return { id: d.id, rows, at: indexed(rows), format: derivedFormat(d), unit: d.unit, sources: [source(a), source(b)], multiple: true };
}

const tableFor = (id: string, byId: Map<string, Ranking>): Table | undefined => {
  if (id.startsWith(DERIVED_PREFIX)) { const d = derivedById.get(id); return d && derivedTable(d, byId); }
  const r = byId.get(id);
  return r && rankingTable(r);
};

// ── Wording ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A place held by more than three countries (zeros, shared scores) is no answer to "where does it stand". */
const crowded = (t: Table, x: Row) => t.rows.filter((y) => y.rank === x.rank).length > 3;
const times = (x: number) => `${x >= 10 ? Math.round(x).toLocaleString("en-US") : x.toFixed(1)}×`;
/** "Is it also near the top?": yes in the top tenth (at least the top 10), no in the bottom half, else in between. */
export const verdict = (rank: number, n: number) => (rank <= Math.max(10, n / 10) && rank <= n / 2 ? "Yes" : rank > n / 2 ? "No" : "Not quite");

/**
 * The questions open at one state: `tableId` (a ranking or a derived table) about `country`. `reader`: the country a comparison
 * is made with. In order of kind; `pickQuestions` chooses which the reader sees. Empty when the country is not in the table.
 */
export function questionOptions(tableId: string, country: string, rankings: Ranking[], name: Name, reader = DEFAULT_READER): QuestionOption[] {
  const byId = new Map(rankings.map((r) => [r.id, r]));
  const here = tableFor(tableId, byId);
  const own = here?.at.get(country);
  if (!here || !own) return [];
  const say = (code: string) => countryInText(name(code) ?? code);
  const mark = (t: Table, x: Row): QuestionMark => ({ code: x.country, name: name(x.country) ?? x.country, flag: flagEmoji(x.country), rank: x.rank, value: t.format(x.value) });
  const subject = say(country);
  const out: QuestionOption[] = [];
  const base = (t: Table, marks: Row[]) => ({ marks: marks.map((m) => mark(t, m)), n: t.rows.length, unit: t.unit, sources: t.sources });

  // The same country on a related ranking.
  const asked = new Set<string>();
  const edge = (id: string, reason?: string, label?: string) => {
    const r = byId.get(id);
    if (!r || id === tableId || asked.has(id)) return;
    const t = rankingTable(r), x = t?.at.get(country);
    if (!t || !x || crowded(t, x)) return;
    const tp = topic(id);
    const question = tp ? tp.of.replaceAll("{c}", subject) : `Where does ${subject} stand on ${questionLabel(r)}?`;
    if (out.some((o) => o.question === cap(question))) return;
    asked.add(id);
    const fact = `${cap(subject)} is #${x.rank} of ${t.rows.length} at ${t.format(x.value)}.`;
    out.push({ key: `${id}:${country}`, kind: "edge", tag: tp?.tag ?? label ?? "Another measure", question: cap(question),
      answer: tp?.top ? `${verdict(x.rank, t.rows.length)}. ${fact}` : fact, note: tp?.note ?? reason,
      ...base(t, [x]), next: { table: id, country } });
  };
  const d = derivedById.get(tableId), tp = topic(tableId);
  for (const id of d?.to ?? tp?.to ?? []) edge(id);
  // No hand-written topic: the computed graph, one edge per relation type first, then the rest.
  const ranking = byId.get(tableId);
  if (!d && !tp && ranking) {
    const usable = narrativeEdges(ranking, rankings).filter((e) => {
      const s = classifySemantics(e.to);
      if (e.type === "TEMPORAL_CHANGE" || e.reason.startsWith("Same industry") || !isCountryList(e.to) || s.confidence < LOW_CONFIDENCE || UNCOMPARABLE.has(s.type)) return false;
      // A ranking without a topic must be linked by a concept, not by a similar order, and read as a subject, not as a
      // database series ("population, age 02, female"): nobody asks that next.
      return !!topic(e.to.id) || (e.type !== "CORRELATES" && !/^(?:wbx?|wdi)-/.test(e.to.id));
    });
    const types = new Set<string>();
    const first = usable.filter((e) => !types.has(e.type) && types.add(e.type));
    for (const e of [...first, ...usable.filter((x) => !first.includes(x))].slice(0, 8)) edge(e.to.id, `${e.reason}.`, NARRATIVE_LABEL[e.type]);
  }
  // Subjects that can be asked about any country, so a trail does not run dry.
  for (const id of ["gdp-per-capita", "happiness", "population", "older-population", "internet-speed-fixed", "press-freedom-index"]) edge(id);

  // Two rankings divided into a new one, when this is one of the two.
  const led = tp?.lead?.kind === "derived" ? tp.lead.id : undefined;
  for (const x of [...DERIVED].sort((a, b) => Number(b.id === led) - Number(a.id === led))) if (x.id === led || x.a === tableId || (x.b === tableId && tableId !== "population")) {
    const t = derivedTable(x, byId), top = t?.rows[0];
    if (!t || !top) continue;
    const mine = top.country === country ? undefined : t.at.get(country);
    out.push({ key: x.id, kind: "derived", tag: x.tag, question: x.question,
      answer: `${cap(x.says.replace("{c}", say(top.country)).replace("{v}", t.format(top.value)))}, the most of ${t.rows.length} countries${x.b === "population" ? " with at least one million people" : ""}.${mine ? ` ${cap(subject)} is #${mine.rank} at ${t.format(mine.value)}.` : ""}`,
      note: x.note, ...base(t, mine ? [top, mine] : [top]), next: { table: x.id, country: top.country } });
  }

  // The question this list's own answer raises first (Topic.lead).
  const lead = tp?.lead;
  if (lead?.kind === "leader") {
    const r = byId.get(lead.to), t = r && rankingTable(r), top = t?.rows[0];
    if (t && top && top.country !== country && t.rows[1]?.rank !== 1) {
      const mine = t.at.get(country);
      out.push({ key: `lead:${tableId}`, kind: "lead", tag: lead.tag, question: lead.ask,
        answer: `${cap(say(top.country))} is #1 of ${t.rows.length} at ${t.format(top.value)}${mine ? `; ${subject} is #${mine.rank} at ${t.format(mine.value)}` : ""}.`,
        note: lead.note, ...base(t, mine ? [top, mine] : [top]), next: { table: lead.to, country: top.country } });
    }
  } else if (lead?.kind === "bottom") {
    const low = here.rows.at(-1)!, n = here.rows.length, below = here.rows.filter((x) => x.value < 0).length;
    if (low.value < 0 && low.country !== country && here.rows.at(-2)?.value !== low.value) out.push({ key: `lead:${tableId}`, kind: "lead", tag: lead.tag, question: lead.ask,
      answer: `${cap(say(low.country))}, #${low.rank} of ${n} at ${here.format(low.value)}; ${lead.says.replace("{k}", String(below)).replace("{n}", String(n))}.`,
      note: lead.note, ...base(here, [low]), next: { table: tableId, country: low.country } });
  } else if (lead?.kind === "within") {
    const r = byId.get(lead.to), t = r && rankingTable(r);
    const group = t ? here.rows.filter((x) => x.value >= lead.min).flatMap((x) => t.at.get(x.country) ?? []).sort((a, b) => b.value - a.value) : [];
    // Places are recounted inside the group, and the answer says which group.
    const rows = group.map((x) => ({ ...x, rank: group.findIndex((y) => y.value === x.value) + 1 }));
    const [top, second] = rows, mine = rows.find((x) => x.country === country);
    if (t && rows.length >= 5 && top.country !== country && second.rank !== 1) out.push({ key: `lead:${tableId}`, kind: "lead", tag: lead.tag, question: lead.ask,
      answer: `${cap(say(top.country))}, at ${t.format(top.value)}: #1 of the ${rows.length} ${lead.group}.${mine ? ` ${cap(subject)} is #${mine.rank} at ${t.format(mine.value)}.` : ""}`,
      note: lead.note, ...base(t, mine ? [top, mine] : [top]), n: rows.length, sources: [...here.sources, ...t.sources], next: { table: lead.to, country: top.country } });
  }

  // The reader's country on this ranking.
  const home = reader === country ? undefined : here.at.get(reader);
  if (home && !crowded(here, home)) {
    const hi = Math.max(home.value, own.value), lo = Math.min(home.value, own.value);
    const ratio = here.multiple && lo > 0 ? hi / lo : 0;
    const gap = ratio >= 1.1 && ratio <= 1000 ? ` That is a ${times(ratio)} gap.` : "";
    out.push({ key: `compare:${tableId}:${[country, reader].sort().join("-")}`, kind: "compare", tag: "Compare", question: `How does ${say(reader)} compare?`,
      answer: `${cap(say(reader))} is #${home.rank} of ${here.rows.length} at ${here.format(home.value)}; ${subject} is #${own.rank} at ${here.format(own.value)}.${gap}`,
      ...base(here, [home, own]), next: { table: tableId, country: reader } });
  }

  // Who leads this ranking, when it is another country (a shared #1 has no single name).
  const first = here.rows[0];
  if (first.country !== country && here.rows[1]?.rank !== 1) {
    const r = byId.get(tableId);
    out.push({ key: `leader:${tableId}`, kind: "leader", tag: "Who leads", question: d?.question ?? tp?.ask ?? `So who is #1 in “${r?.title}”?`,
      answer: `${cap(say(first.country))} is #1 of ${here.rows.length} at ${here.format(first.value)}; ${subject} is #${own.rank} at ${here.format(own.value)}.`,
      note: d?.note ?? tp?.note, ...base(here, [first, own]), next: { table: tableId, country: first.country } });
  }
  return out;
}

/** The trail a ranking page opens with: what the page has just shown, as a statement, and what that makes you ask. `shown`: places the page
 *  already printed above (its scroll story's rows), so the trail does not ask them again. */
export function questionTrail(r: Ranking, rankings: Ranking[], name: Name, shown: QuestionOption["next"][] = []): QuestionTrailData | undefined {
  const t = rankingTable(r);
  if (!t) return undefined;
  const [top, second] = t.rows;
  // A shared #1 has no single country to follow.
  if (!top || second?.rank === 1) return undefined;
  const options = questionOptions(r.id, top.country, rankings, name);
  const start = { table: r.id, country: top.country };
  const told = [...new Set([start, ...shown].map(stateKey))];
  const first = pickQuestions(options, [], told);
  if (first.length < 2) return undefined;
  const mark: QuestionMark = { code: top.country, name: name(top.country) ?? top.country, flag: flagEmoji(top.country), rank: 1, value: t.format(top.value) };
  return { known: `${cap(countryInText(mark.name))} is #1 of ${t.rows.length}, at ${mark.value}.`, mark, n: t.rows.length, start, told, options: first };
}
