import { editorialProfile } from "./editorial-profiles.ts";
import { isCountryList, rankingEntity } from "./entity.ts";
import { formatValue, ranked } from "./format.ts";
import { countryInText, isOrdinal, nameInText, profileRanking, times } from "./insight-engine.ts";
import type { Divergence } from "./rank-pairs.ts";
import { countryValues, crowded, midranks, placesOf, spearman } from "./ranking-correlations.ts";
import { classifySemantics, semanticReading } from "./semantics.ts";
import type { TierProfile } from "./tiers.ts";
import type { RankedEntry, Ranking } from "./types";

// The explainer under Key Takeaways: what the chart does not show by itself. Nothing here restates the order (#1, #2, #3 are on
// the chart); each section joins the rows to something else or measures their shape: income and population (other published
// rankings), regional and per-capita representation, where the list breaks, how fragile mid-table positions are, and how
// concentrated a total is. Every sentence is arithmetic on rows (src/lib/editorial-profiles.ts,
// src/lib/semantics.ts). Context the rows cannot show — why a region leads, how a publisher weights its criteria — comes only
// from reviewed, source-cited notes (data/editorial/explainers/<id>.json, src/lib/explainer-notes.ts), never from here.

export type ExplainerSection = {
  heading: string; paragraphs: string[]; sources?: { title: string; url: string }[];
  /** A one-sentence finding Key Takeaways may use when the insight engine found fewer than three. */
  takeaway?: string;
  /** Its part in the page's argument (src/lib/story-plan.ts): a pattern that supports a finding, a result that cuts against the
   * obvious reading, or a definition. Reviewed notes carry none. */
  role?: StoryRole;
  /** How strong this instance is, 0–1, from the same arithmetic the sentences print: decides whether and where it appears. */
  score?: number;
};
export type StoryRole = "evidence" | "twist" | "definition";
const clamp01 = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 100) / 100;
export type CountryLookup = (code: string) => { name: string; region: string } | undefined;

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => WORDS[n] ?? n.toLocaleString("en-US");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const SMALL = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "vs."]);
/** Headline case: "which universities rank highest in south korea" stays readable; names and acronyms keep their case. */
const titleCase = (s: string) => s.split(" ").map((w, i) => (i > 0 && SMALL.has(w) ? w : cap(w))).join(" ");
const regionText = (region: string) => (region === "Americas" ? "the Americas" : region);
const NO_LEAGUE = new Set(["local-currency", "binary", "p-value", "projection"]);
/** "Asia has three and the Americas has one." */
const restOf = (groups: { label: string; count: number }[]) => (groups.length ? ` ${list(groups.map((g, i) => `${i ? g.label : cap(g.label)} has ${word(g.count)}`))}.` : "");

/** A difference between two values, in the ranking's own terms: "4.0 points", "3.1 percentage points", "$12B". */
function difference(r: Ranking, d: number): string {
  const n = Math.abs(d).toLocaleString("en-US", { maximumFractionDigits: r.decimals ?? 1, minimumFractionDigits: r.decimals ?? 0 });
  if (r.suffix.trim() === "%") return `${n} percentage points`;
  if (r.prefix || r.suffix) return formatValue(r, Math.abs(d));
  return `${n} points`;
}

type Group = { key: string; label: string; count: number; best: RankedEntry };
function groupBy(rows: RankedEntry[], key: (x: RankedEntry) => string | undefined, label: (k: string) => string): Group[] {
  const m = new Map<string, Group>();
  for (const x of rows) {
    const k = key(x);
    if (!k) continue;
    const g = m.get(k);
    if (g) g.count++;
    else m.set(k, { key: k, label: label(k), count: 1, best: x });
  }
  return [...m.values()].sort((x, y) => y.count - x.count || x.best.rank - y.best.rank);
}

/** Where the leaders are: regions (and, for universities, cities or athletes, countries) in the top 10 against the whole list. */
function geography(r: Ranking, rows: RankedEntry[], countryOf: CountryLookup, tiers: TierProfile | null): ExplainerSection | null {
  if (rows.length < 15 || r.scope || NO_LEAGUE.has(editorialProfile(r).id)) return null;
  const e = rankingEntity(r);
  const countryRows = isCountryList(r);
  if (!countryRows && !e.inCountries) return null;
  if (rows.filter((x) => x.country && countryOf(x.country)?.region).length < rows.length * 0.9) return null;
  const top = rows.slice(0, 10);
  const region = (x: RankedEntry) => (x.country ? countryOf(x.country)?.region || undefined : undefined);
  const countryName = (code: string) => countryInText(countryOf(code)?.name ?? code);
  const topRegions = groupBy(top, region, regionText);
  const allRegions = groupBy(rows, region, regionText);
  const lead = topRegions[0];
  if (!lead) return null;
  const out: string[] = [];
  let heading: string;
  const ordinalTop = isOrdinal(r) ? "first 10" : "top 10";
  if (!countryRows) {
    // Universities, cities, athletes: countries inside regions.
    const topCountries = groupBy(top, (x) => x.country, countryName);
    const allCountries = groupBy(rows, (x) => x.country, countryName);
    const c1 = topCountries[0];
    heading = lead.count >= 6 ? `${cap(lead.label)} Holds ${cap(word(lead.count))} of the ${titleCase(ordinalTop)}`
      : c1.count >= 3 ? `${cap(c1.label)} Has ${cap(word(c1.count))} of the ${titleCase(ordinalTop)}` : `Where the ${titleCase(ordinalTop)} ${titleCase(e.many)} Are`;
    const inLead = groupBy(top.filter((x) => region(x) === lead.key), (x) => x.country, countryName);
    out.push(`${cap(word(lead.count))} of the ${ordinalTop} are in ${lead.label}${inLead.length > 1 ? `: ${list(inLead.map((g) => `${word(g.count)} in ${g.label}`))}` : inLead[0] ? `, all in ${inLead[0].label}` : ""}.${restOf(topRegions.slice(1))}`);
    const spread = allCountries.slice(0, 3).filter((g) => g.count > 1);
    if (spread.length >= 2) out.push(`Across all ${rows.length} ${e.many}, ${spread[0].label} has the most (${spread[0].count}), ahead of ${list(spread.slice(1).map((g) => `${g.label} (${g.count})`))}. In all, ${allCountries.length} countries and territories are represented.`);
  } else {
    heading = lead.count >= 6 ? `${cap(lead.label)} Dominates the ${titleCase(ordinalTop)}` : lead.count >= 4 ? `${cap(lead.label)} Has ${cap(word(lead.count))} of the ${titleCase(ordinalTop)}` : `A ${titleCase(ordinalTop)} Spread Across Regions`;
    const whole = allRegions.find((g) => g.key === lead.key)!;
    const share = whole.count / rows.length;
    out.push(`${cap(word(lead.count))} of the ${ordinalTop} are in ${lead.label}, ${lead.count / 10 > share + 0.15 ? `although it accounts for only ${whole.count} of the ${rows.length} listed (${Math.round(share * 100)}%)` : `which accounts for ${whole.count} of the ${rows.length} listed`}.${restOf(topRegions.slice(1))}`);
    if (tiers?.geography && !tiers.geography.startsWith(`${lead.count} of the top`)) out.push(tiers.geography);
  }
  // The best entry from each region not leading, the "rising elsewhere" angle without claiming a trend the snapshot cannot show.
  const others = allRegions.filter((g) => g.key !== lead.key && g.best.rank <= Math.max(30, rows.length / 3)).sort((x, y) => x.best.rank - y.best.rank).slice(0, 3);
  if (others.length) out.push(`${lead.best.rank === 1 ? `Outside ${lead.label}, the highest-placed ${others.length === 1 ? "entry is" : "entries are"}` : `The highest-placed ${others.length === 1 ? "entry" : "entries"} from other regions ${others.length === 1 ? "is" : "are"}`} ${list(others.map((g) => `${nameInText(g.best, r)}${!countryRows && g.best.country ? ` (${countryName(g.best.country)})` : ""} at #${g.best.rank} in ${g.label}`))}.`);
  // The region sentence is a takeaway only when one region clearly holds the top (six or more of ten).
  // Strength: how many of the ten one region holds, more when that region is a small part of the whole list.
  const share = (allRegions.find((g) => g.key === lead.key)?.count ?? 0) / rows.length;
  const score = clamp01(0.15 + (lead.count - 3) * 0.1 + (lead.count / 10 > share + 0.15 ? 0.1 : 0));
  return { heading, paragraphs: out, takeaway: lead.count >= 6 ? out[0].split(/(?<=\.) /)[0] : undefined, role: "evidence", score };
}

/** Why rankings differ: the same countries ordered by a related measure (curated pairs, src/lib/rank-pair-list.ts). */
function otherMeasure(r: Ranking, divergences: Divergence[]): ExplainerSection | null {
  const d = divergences.find((x) => x.biggest.some((y) => y.here !== y.there));
  if (!d) return null;
  const moved = d.biggest.filter((y) => y.here !== y.there).slice(0, 3);
  const other = d.other.short ?? d.other.title;
  const move = Math.max(...moved.map((y) => Math.abs(y.here - y.there)));
  return {
    heading: "Does Another Measure Agree?", role: "twist", score: clamp01(0.4 + move / 40),
    paragraphs: [
      `Set this table beside ${other} (${d.question.replace(/\?$/, "").replace(/^./, (ch) => ch.toLowerCase())}). Ranked among the ${d.count} countries that appear in both, ${list(moved.map((y) => `${countryInText(y.name)} is #${y.here} here but #${y.there} there`))}.`,
      `A position answers one question. The two tables measure different things${d.periods ? ` and cover different periods (${d.periods[0]} and ${d.periods[1]})` : ""}, so a different order is not a contradiction; it shows what each measure leaves out.`,
    ],
  };
}

/** What this kind of number measures and what it does not (definitions only). */
function reading(r: Ranking): ExplainerSection | null {
  const profile = editorialProfile(r);
  const lines = [semanticReading(classifySemantics(r), rankingEntity(r).many), profile.interpretation].filter(Boolean);
  return lines.length ? { heading: "What This Measure Shows — and What It Doesn’t", paragraphs: lines, role: "definition", score: 0 } : null;
}

type Lookup = (id: string) => Ranking | undefined;
const pct = (x: number) => (x >= 0.095 ? `${Math.round(x * 100)}%` : x >= 0.0095 ? `${(x * 100).toFixed(1)}%` : `${(x * 100).toPrecision(1)}%`);

/** Positions of the shared countries in both tables, recounted within the shared sample as midranks, for the correlation. `places` are the same
 *  positions as a reader sees them (ties share the first place, as in the table). */
function pairedRanks(r: Ranking, other: Ranking, transform?: (code: string, value: number) => number | undefined) {
  const left = countryValues(r), right = countryValues(other);
  if (!left || !right) return null;
  const codes = [...left.keys()].filter((c) => right.has(c));
  if (codes.length < 30) return null;
  const vals = codes.map((c) => transform ? transform(c, left.get(c)!) : left.get(c)!);
  const keep = codes.map((_, k) => vals[k] !== undefined && Number.isFinite(vals[k]));
  const cs = codes.filter((_, k) => keep[k]);
  const here = midranks(vals.filter((_, k) => keep[k]) as number[], r.order);
  const there = midranks(cs.map((c) => right.get(c)!), other.order);
  const places = { here: placesOf(vals.filter((_, k) => keep[k]) as number[], r.order), there: placesOf(cs.map((c) => right.get(c)!), other.order) };
  return { codes: cs, here, there, places, rho: spearman(here, there) };
}

/** "Does income explain it?": the rank correlation with GDP per person, and the countries furthest from what income predicts. */
function income(r: Ranking, lookup: Lookup, countryOf: CountryLookup): ExplainerSection | null {
  const gdp = lookup("gdp-per-capita");
  if (!gdp || /gdp|gni|income/i.test(`${r.id} ${r.title}`) || NO_LEAGUE.has(editorialProfile(r).id)) return null;
  const pr = pairedRanks(r, gdp);
  if (!pr || pr.rho === undefined || Math.abs(pr.rho) > 0.95) return null;
  const { rho, codes, places } = pr;
  const n = codes.length;
  const name = (c: string) => countryInText(countryOf(c)?.name ?? c);
  const top = r.order === "asc" ? "nearer the top of this list (lower values)" : "nearer the top of this list";
  const strength = Math.abs(rho) >= 0.7 ? "strongly" : Math.abs(rho) >= 0.4 ? "clearly" : "only loosely";
  const out: string[] = [];
  let heading: string;
  if (Math.abs(rho) < 0.2) {
    heading = "Income Does Not Predict This Ranking";
    out.push(`Rich and poor countries are mixed throughout this list. Across the ${n} countries that also have GDP per person data (${gdp.asOf ?? gdp.year}), the rank correlation between the two orders is ${rho.toFixed(2)}, close to none: knowing how rich a country is tells you almost nothing about where it stands here.`);
  } else {
    heading = rho > 0 ? (Math.abs(rho) >= 0.4 ? "Richer Countries Rank Higher" : "Income Explains Only Part of the Order") : (Math.abs(rho) >= 0.4 ? "Poorer Countries Rank Higher" : "Income Explains Only Part of the Order");
    out.push(`Across the ${n} countries that also have GDP per person data (${gdp.asOf ?? gdp.year}), ${rho > 0 ? "richer" : "poorer"} countries are ${strength} ${top} (rank correlation ${rho.toFixed(2)}). It is an association, not proof that income causes the result.`);
  }
  if (Math.abs(rho) >= 0.3) {
    // Entries far from what income predicts: near the top here but far down by income, and the reverse.
    const idx = codes.map((c, k) => ({ c, h: places.here[k], t: places.there[k] })).filter((x) => !crowded(places.here, x.h));
    const gap = Math.max(20, Math.round(n / 5));
    const sign = rho > 0 ? 1 : -1;
    const above = idx.filter((x) => x.h <= 20 && sign * (x.t - x.h) >= gap).sort((a, b) => sign * (b.t - b.h) - sign * (a.t - a.h)).slice(0, 3);
    const below = idx.filter((x) => (sign > 0 ? x.t <= 20 : x.t >= n - 19) && sign * (x.h - x.t) >= gap).sort((a, b) => sign * (b.h - b.t) - sign * (a.h - a.t)).slice(0, 3);
    // Plain position differences, not "better/worse than expected": #1 is not always the good end, and income predicts nothing.
    const moveWord = (h: number, t: number) => (h < t ? "far higher" : "far lower");
    if (above.length) out.push(`${cap(list(above.map((x) => `${name(x.c)} is #${x.h} here but #${x.t} by GDP per person`)))}: ${above.length > 1 ? "they rank" : "it ranks"} ${moveWord(above[0].h, above[0].t)} here than by income.`);
    if (below.length) out.push(`The other way round, ${list(below.map((x) => `${name(x.c)} is #${x.t} by GDP per person but #${x.h} here`))}.`);
  }
  out.push(`Positions are recounted among the ${n} countries in both tables.`);
  // No link, or countries far off the income line, cut against the expectation that money explains the order: a twist.
  const outliers = out.some((p) => p.includes(" by GDP per person but #") || p.includes("here than by income"));
  const role: StoryRole = Math.abs(rho) < 0.2 || outliers ? "twist" : "evidence";
  // Told as a twist, the exceptions come first and the correlation follows as the rule they break.
  if (role === "twist" && outliers) { const rule = out.shift()!; out.splice(out.length - 1, 0, rule); }
  if (role === "twist" && Math.abs(rho) >= 0.2) heading = out.some((p) => p.includes("far higher here than by income")) ? "Some Countries Rank Far Higher Here Than by Income"
    : out.some((p) => p.includes("far lower here than by income")) ? "Some Countries Rank Far Lower Here Than by Income" : "Where This List and Income Disagree";
  const score = clamp01(Math.abs(rho) < 0.2 ? 0.7 : outliers ? 0.45 + Math.abs(rho) * 0.25 : Math.abs(rho) * 0.75);
  const takeaway = Math.abs(rho) < 0.2 ? `Income tells you little here: the order barely tracks GDP per person (rank correlation ${rho.toFixed(2)})`
    : Math.abs(rho) >= 0.5 ? `${rho > 0 ? "Richer" : "Poorer"} countries tend to rank higher (rank correlation with GDP per person ${rho.toFixed(2)})` : undefined;
  return { heading, paragraphs: out, takeaway, role, score };
}

/** The per-person section's heading, which a page telling it as its main story leaves out (src/lib/narrative.ts). */
export const PER_PERSON = "Adjusted for Population, the Order Changes";

/** Totals partly measure size: re-rank per person and say who moves. Only for amounts that add up (counts, output, emissions…). */
function perPerson(r: Ranking, lookup: Lookup, countryOf: CountryLookup): ExplainerSection | null {
  const p = profileRanking(r);
  const pop = lookup("population");
  // Population itself, and figures already per person, are not re-divided; counts of people of a kind (millionaires, refugees) are.
  if (!pop || !p.additive || p.kind !== "quantity" || r.order === "asc"
    || /population|inhabitants|per (capita|person|head|adult|1,000|100)/i.test(`${r.id} ${r.title} ${r.unit}`)) return null;
  const popOf = countryValues(pop);
  if (!popOf) return null;
  const sized = pairedRanks(r, pop);
  if (!sized || sized.rho === undefined || sized.rho < 0.4) return null;
  // Countries of at least one million people, so a microstate's per-person figure does not take first place on a rounding.
  const per = pairedRanks(r, pop, (c, v) => (popOf.get(c)! >= 1 ? v / popOf.get(c)! : undefined));
  if (!per) return null;
  const name = (c: string) => countryInText(countryOf(c)?.name ?? c);
  // Both places are counted inside that one sample, and ties share a place as in the table (#13, #13, #15).
  const total = countryValues(r)!;
  const totals = placesOf(per.codes.map((c) => total.get(c)!));
  const rows = per.codes.map((c, k) => ({ c, per: per.places.here[k] }));
  const raw = new Map(per.codes.map((c, k) => [c, totals[k]]));
  const firstPer = rows.find((x) => x.per === 1);
  const leader = per.codes[totals.indexOf(1)];
  const leaderPer = rows.find((x) => x.c === leader);
  if (!firstPer || !leaderPer || firstPer.c === leader) return null;
  const climbers = rows.filter((x) => x.per <= 10 && (raw.get(x.c) ?? 0) - x.per >= 15 && x.c !== firstPer.c).sort((a, b) => a.per - b.per).slice(0, 3);
  const out = [
    `The order follows population ${sized.rho >= 0.7 ? "closely" : "in part"} (rank correlation with population ${sized.rho.toFixed(2)}): big countries post big totals. Divide by population and the picture changes.`,
    `Among the ${rows.length} countries with at least one million people, ${name(firstPer.c)} would be first per person (it is #${raw.get(firstPer.c)} of them on the total), while ${name(leader)}, first on the total, would be #${leaderPer.per}.${climbers.length ? ` ${cap(list(climbers.map((x) => `${name(x.c)} rises from #${raw.get(x.c)} to #${x.per}`)))}.` : ""}`,
  ];
  return { heading: PER_PERSON, paragraphs: out, role: "twist", score: clamp01(0.6 + leaderPer.per / 60), takeaway: `Per person, ${name(firstPer.c)} would lead and ${name(leader)} would be #${leaderPer.per}` };
}

/** Athletes, universities, cities: which countries hold far more (or fewer) entries than their share of the world's people. */
function representation(r: Ranking, rows: RankedEntry[], lookup: Lookup, countryOf: CountryLookup): ExplainerSection | null {
  const e = rankingEntity(r);
  // A top 10 is too few entries to set against shares of the world's population: 4 of 10 is a selection, not a rate.
  if (r.scope || isCountryList(r) || !e.inCountries || rows.length < 20) return null;
  const pop = lookup("population");
  const popOf = pop && countryValues(pop);
  if (!popOf) return null;
  const world = [...popOf.values()].reduce((a, b) => a + b, 0);
  const counts = new Map<string, number>();
  for (const x of rows) if (x.country) counts.set(x.country, (counts.get(x.country) ?? 0) + 1);
  if ([...counts.keys()].filter((c) => popOf.has(c)).length < 3) return null;
  const n = rows.length;
  const name = (c: string) => countryInText(countryOf(c)?.name ?? c);
  const minCount = n >= 50 ? 3 : 2;
  const over = [...counts].filter(([c, k]) => k >= minCount && popOf.has(c)).map(([c, k]) => ({ c, k, ratio: (k / n) / (popOf.get(c)! / world) }))
    .filter((x) => x.ratio >= 5).sort((a, b) => b.ratio - a.ratio).slice(0, 2);
  // The two most populous countries, as the counterweight: a large share of people, few entries.
  const giants = [...popOf].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c, v]) => ({ c, k: counts.get(c) ?? 0, share: v / world }));
  const giantShare = giants.reduce((a, g) => a + g.share, 0);
  const giantCount = giants.reduce((a, g) => a + g.k, 0);
  const under = n >= 20 && giantCount / n < giantShare / 3;
  if (!over.length && !under) return null;
  const out: string[] = [];
  if (over.length) out.push(`${list(over.map((x) => `${name(x.c)} has ${x.k} of the ${n} ${e.many} (${pct(x.k / n)}) with about ${pct(popOf.get(x.c)! / world)} of the world’s population`))}${over.length === 1 ? `: about ${times(over[0].ratio)} times its population share` : ""}.`);
  if (under) out.push(`At the other end, ${list(giants.map((g) => name(g.c)))}, home to ${pct(giantShare)} of the world’s people, account for ${giantCount === 0 ? "none" : `${giantCount} (${pct(giantCount / n)})`} of the ${n}.`);
  out.push(`Population is only a yardstick: a list like this reflects where ${e.many} are counted and how the source selects them, not talent per head.`);
  const lead = over[0];
  return {
    // Says what the list shows about these entries (a count against a population share), not a judgement about the country.
    heading: lead ? `${cap(name(lead.c))} Has ${lead.k} of the ${n} ${cap(e.many)}` : `The Most Populous Countries Have Few of These ${cap(e.many)}`,
    paragraphs: out, role: "twist", score: clamp01(lead ? 0.45 + Math.log10(lead.ratio) / 4 : 0.55),
    takeaway: lead ? `${cap(name(lead.c))} has ${lead.k} of the ${n} ${e.many} with about ${pct(popOf.get(lead.c)! / world)} of the world’s population` : undefined,
  };
}

/**
 * Where the list breaks: the widest gap between neighbours near the top, against the typical gap. Amounts (quantities) compare
 * ratios, since a total's steps grow with its size; scores and rates compare differences.
 */
function breaks(r: Ranking, rows: RankedEntry[]): ExplainerSection | null {
  const p = profileRanking(r);
  if ((p.kind !== "quantity" && p.kind !== "level") || rows.length < 10 || NO_LEAGUE.has(editorialProfile(r).id)) return null;
  const ratioMode = p.kind === "quantity" && rows.every((x) => x.value > 0);
  const step = (a: number, b: number) => (ratioMode ? Math.abs(Math.log(a / b)) : Math.abs(a - b));
  const steps = rows.slice(1).map((x, k) => step(rows[k].value, x.value));
  const positive = steps.filter((d) => d > 0).sort((a, b) => a - b);
  const typical = positive[Math.floor(positive.length / 2)];
  if (!typical) return null;
  const window = Math.min(10, steps.length);
  let k = 0;
  for (let j = 1; j < window; j++) if (steps[j] > steps[k]) k = j;
  const ratio = steps[k] / typical;
  if (ratio < 4 || (ratioMode && steps[k] < Math.log(1.25))) return null;
  const size = k + 1;
  const e = rankingEntity(r);
  const above = rows.slice(0, size);
  const sizeWord = size <= 10 ? cap(word(size)) : String(size);
  const heading = size === 1 ? `${cap(nameInText(rows[0], r))} Is in a Class of Its Own` : `The Top ${sizeWord} Are a Group Apart`;
  const lastIn = `${cap(nameInText(rows[k], r))}${size > 1 ? `, the last of the ${word(size)},` : ""}`;
  const next = `${nameInText(rows[k + 1], r)} at #${rows[k + 1].rank}`;
  const gapText = ratioMode
    ? `${lastIn} is ${times(rows[k].value / rows[k + 1].value)} times ${next}, while neighbouring entries elsewhere in the list typically differ by about ${Math.round((Math.exp(typical) - 1) * 100)}%.`
    : `${lastIn} is ${difference(r, rows[k].value - rows[k + 1].value)} ${r.order === "asc" ? "below" : "above"} ${next}, ${times(ratio)} times the typical gap between neighbouring entries (${difference(r, typical)}).`;
  return {
    heading, role: "evidence", score: clamp01(0.4 + Math.log10(ratio / 4) * 0.5),
    paragraphs: [
      `The widest break near the top of the list comes right after #${size}. ${gapText}`,
      size === 1 ? `Everyone else is competing for second place: below the leader the table is far more tightly packed.` : `Within the group the order can swap easily; breaking into it from below takes a jump far larger than the usual step between places. ${cap(list(above.slice(0, 5).map((x) => nameInText(x, r))))}${size > 5 ? ` and ${size - 5} more` : ""} make up the group.`,
    ],
    takeaway: size === 1 ? `${cap(nameInText(rows[0], r))} is in a class of its own: the gap to #2 is ${times(ratio)} times the typical step between neighbours` : `The top ${size} form a group apart: the gap below them is ${times(ratio)} times the typical step between neighbours`,
  };
}

/** How fragile mid-table positions are: the gain needed to climb ten places in the middle versus at the top. */
function sensitivity(r: Ranking, rows: RankedEntry[]): ExplainerSection | null {
  const p = profileRanking(r);
  // Scores and rates only: for totals a ten-place climb is trivially cheaper in mid-table, because the values themselves shrink.
  if (p.kind !== "level" || rows.length < 30 || p.distinct < rows.length / 2 || NO_LEAGUE.has(editorialProfile(r).id)) return null;
  const mid = Math.floor(rows.length / 2);
  const climbMid = Math.abs(rows[mid - 10].value - rows[mid].value);
  const climbTop = Math.abs(rows[0].value - rows[10].value);
  if (!climbMid || climbTop / climbMid < 3) return null;
  const e = rankingEntity(r);
  return {
    heading: "Small Changes Move the Middle of the Table", role: "evidence", score: 0.3,
    paragraphs: [
      `Positions are fragile in the crowded middle. For the ${e.one} at #${rows[mid].rank}, climbing ten places would take ${difference(r, climbMid)}; climbing from #11 to #1 would take ${difference(r, climbTop)}, ${times(climbTop / climbMid)} times as much.`,
      `So a move of several places in mid-table can come from a small change in the underlying figure, or from revisions and rounding in the source, while moves at the top reflect real differences.`,
    ],
  };
}

/** Additive totals: how much of the listed total the top tenth holds, and how little the bottom half does. */
function concentration(r: Ranking, rows: RankedEntry[]): ExplainerSection | null {
  const p = profileRanking(r);
  if (!p.additive || p.kind !== "quantity" || rows.length < 20 || p.negatives || r.order === "asc") return null;
  const total = rows.reduce((a, x) => a + x.value, 0);
  if (total <= 0) return null;
  const k = Math.ceil(rows.length / 10);
  const top = rows.slice(0, k).reduce((a, x) => a + x.value, 0) / total;
  const bottom = rows.slice(Math.ceil(rows.length / 2)).reduce((a, x) => a + x.value, 0) / total;
  if (top < 0.4) return null;
  const e = rankingEntity(r);
  const out = [`The top ${k} ${e.many} (a tenth of the list) hold ${pct(top)} of the listed total; the bottom half, ${rows.length - Math.ceil(rows.length / 2)} ${e.many}, hold ${pct(bottom)} between them.`];
  const skew = p.median > 0 && p.mean / p.median >= 1.5;
  if (skew) out.push(`That is why the average (${formatValue(r, p.mean)}) is ${times(p.mean / p.median)} times the median (${formatValue(r, p.median)}): a typical ${e.one} looks nothing like the leaders.`);
  return { role: "evidence", score: clamp01(top), heading: top >= 0.5 ? `A Tenth of the List Holds ${top >= 0.75 ? "Most" : "Half or More"} of the Total` : "Where the Total Sits", paragraphs: out,
    takeaway: `The top ${k} hold ${pct(top)} of the listed total; the bottom half hold ${pct(bottom)}` };
}

export function rankingExplainer(r: Ranking, countryOf: CountryLookup, ctx: { tiers: TierProfile | null; divergences: Divergence[]; lookup: Lookup }): ExplainerSection[] {
  const rows = ranked(r);
  const inc = income(r, ctx.lookup, countryOf);
  const perHead = perPerson(r, ctx.lookup, countryOf);
  const sections = [
    breaks(r, rows),
    geography(r, rows, countryOf, ctx.tiers),
    representation(r, rows, ctx.lookup, countryOf),
    inc,
    perHead,
    concentration(r, rows),
    sensitivity(r, rows),
    // A curated pair is skipped when the income or per-person section already makes the same comparison.
    otherMeasure(r, ctx.divergences.filter((d) => !(inc && d.other.id === "gdp-per-capita") && !(perHead && /per-capita|per-person/.test(d.other.id)))),
    reading(r),
  ];
  return sections.filter((s): s is ExplainerSection => Boolean(s));
}
