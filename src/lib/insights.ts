import { classifySemantics } from "./semantics.ts";
import { nameInText, possessive } from "./insight-engine.ts";
import { editorialProfile } from "./editorial-profiles";
import { formatValue, ranked } from "./format";
import type { Ranking } from "./types";
import { isCountryList, rankingEntity } from "./entity.ts";

// Plain-language highlights generated from a ranking's own numbers. Every sentence is a fact computed from the rows
// (leaders, gaps, spread, regions); nothing is looked up elsewhere, so the text can never disagree with the table.

export type CountryLookup = (code: string) => { name: string; region: string } | undefined;

const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const period = (r: Ranking) => (r.asOf ? MONTH.format(new Date(`${r.asOf}-01T00:00:00Z`)) : String(r.year));

const regionName = (r: string) => (r === "Americas" ? "the Americas" : r);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const times = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString("en-US");
const median = (vs: number[]) => {
  const s = [...vs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function rankingInsights(r: Ranking, countryOf: CountryLookup): string[] {
  const e = ranked(r);
  if (e.length < 3) return [];
  const asc = r.order === "asc";
  const fmt = (v: number) => formatValue(r, v);
  const [a, b, c] = e;
  if (r.entityType === "language") {
    return [
      `In ${period(r)}, ${a.name} was the most studied language on Duolingo, followed by ${b.name} and ${c.name}.`,
      "Duolingo publishes the order of the top 10 languages, not learner counts for each language.",
      `Source: ${r.source.name}, ${period(r)}.`,
    ];
  }
  if (r.entityType === "port") {
    return [
      `In the ${r.editionYear ?? period(r)} edition, Lloyd’s List ranked ${a.name} first, followed by ${b.name} and ${c.name}.`,
      `The public edition gives the order of ${e.length} ports; it does not publish their exact throughput figures.`,
      `Source: ${r.source.name}, ${period(r)}.`,
    ];
  }
  if (r.entityType === "bank") {
    return [
      `In the ${r.editionYear ?? period(r)} edition, ${a.name} ranks first by total assets, followed by ${b.name} and ${c.name}.`,
      `The published table lists ${e.length} banks and rounds assets to ${r.decimals} decimal places in ${r.unit}.`,
      `Source: ${r.source.name}, ${r.editionYear ?? period(r)}.`,
    ];
  }
  if (r.entityType === "product") {
    return [
      `In the ${period(r)} source list, ${a.name} is listed first, followed by ${b.name} and ${c.name}.`,
      "The order follows the cited source; category-specific picks may not be direct head-to-head comparisons.",
      `Source: ${r.source.name}.`,
    ];
  }
  const out: string[] = [];
  const where = r.scope ? `Within ${countryOf(r.scope)?.name ?? r.scope}, ` : "";
  const unit = rankingEntity(r).many;
  // Names as they read mid-sentence ("the United States"), and the measure's own noun when an editor or a confident
  // classifier supplied one, so the sentence says "the most billionaires", not "the highest listed value".
  const say = (x: typeof a) => nameInText(x, r);
  const Say = (x: typeof a) => { const t = say(x); return t[0].toUpperCase() + t.slice(1); };
  const sem = classifySemantics(r);
  const measure = sem.measure;
  const countable = !!measure && (sem.type === "count" || sem.type === "population") && /s$/.test(measure) && measure !== "population";
  const superlative = countable ? `${asc ? "the fewest" : "the most"} ${measure}` : measure ? `the ${asc ? "lowest" : "highest"} ${measure}` : `the ${asc ? "lowest" : "highest"} figure`;
  const when = where ? ` in ${period(r)}` : "";
  const lead = where ? `${where}${say(a)}` : `As of ${period(r)}, ${say(a)}`;
  const tiedTop = e.filter((x) => x.value === a.value);

  // 1. Who leads — a tie is said as a tie, never as "#1 followed by #2" on the same number.
  if (tiedTop.length >= 2) {
    const names = tiedTop.slice(0, 3).map(say);
    const more = tiedTop.length > 3 ? ` and ${tiedTop.length - 3} more` : "";
    out.push(`${where}${where ? "" : `As of ${period(r)}, `}${list(names)}${more} tie for ${superlative}${when}, all at ${fmt(a.value)}.`
      .replace(/^(\p{Ll})/u, (c) => c.toUpperCase()));
  } else {
    out.push(`${lead} has ${superlative}${when}, ${fmt(a.value)}, ahead of ${say(b)} (${fmt(b.value)}) and ${say(c)} (${fmt(c.value)}).`);
  }

  // 2. How far ahead.
  if (tiedTop.length === 1 && sem.relativeComparison && !/rank|score|index|rating|performer|celsius|fahrenheit/i.test(`${r.unit} ${r.title}`) && a.value > 0 && b.value > 0) {
    const ratio = asc ? b.value / a.value : a.value / b.value;
    const [hi, lo] = asc ? [b, a] : [a, b];
    if (ratio >= 1.5) out.push(countable
      ? `${Say(hi)} has ${times(ratio)} times as many ${measure} as ${say(lo)}.`
      : `${possessive(Say(hi))} figure is ${times(ratio)} times ${possessive(say(lo))}.`);
    else if (ratio <= 1.01) out.push(`The top two are virtually level: ${say(a)} and ${say(b)} differ by less than 1%.`);
  }

  // 3. Spread of the whole list.
  if (e.length >= 10) {
    const vs = e.map((x) => x.value);
    const last = e[e.length - 1];
    out.push(
      `Across ${e.length} ${unit}, values run from ${fmt(a.value)} (${say(a)}) to ${fmt(last.value)} (${say(last)}), with a median of ${fmt(median(vs))}.`,
    );
  }

  // 4. Which parts of the world dominate the top of a world ranking.
  if (isCountryList(r) && e.length >= 10) {
    const regions = new Map<string, number>();
    for (const x of e.slice(0, 10)) {
      const region = countryOf(x.country)?.region;
      if (region) regions.set(region, (regions.get(region) ?? 0) + 1);
    }
    const parts = [...regions].sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0])).map(([name, n]) => `${n} from ${regionName(name)}`);
    if (parts.length >= 2) out.push(`By region, the top 10 is made up of ${list(parts)}.`);
    else if (parts.length === 1) {
      const region = [...regions.keys()][0];
      const fullCoverage = e.filter(x => countryOf(x.country)?.region === region).length / e.length;
      if (fullCoverage <= .5 && regions.get(region) === 10) out.push(`All of the top 10 are in ${regionName(region)}, which accounts for ${Math.round(fullCoverage * 100)}% of the listed entries.`);
    }
  }

  // 5. For lists of things (companies, cities…), which countries hold most entries.
  if (rankingEntity(r).inCountries && e.length >= 10) {
    const counts = new Map<string, number>();
    for (const x of e) counts.set(x.country, (counts.get(x.country) ?? 0) + 1);
    const top = [...counts].sort((p, q) => q[1] - p[1]).slice(0, 3).filter(([, n]) => n > 1);
    if (top.length) {
      const part = ([code, n]: [string, number]) => `${countryOf(code)?.name ?? code} (${n})`;
      out.push(`${part(top[0]).replace(/ \((\d+)\)$/, " leads with $1")} of the ${e.length} ${rankingEntity(r).many}${top.length > 1 ? `, followed by ${list(top.slice(1).map(part))}` : ""}.`);
    }
  }

  // 6. Where the figures come from.
  const unverified = r.source.kind === "agent" && r.source.verified === false;
  out.push(
    `Source: ${r.source.name}, ${period(r)}.${r.unit ? ` Unit: ${r.unit}.` : ""}` +
      (unverified ? " They were collected by an AI agent from the pages listed below and have not yet been checked by a person." : ""),
  );
  return out;
}

function rankingFinding(r: Ranking): string {
  const entries = ranked(r);
  const first = entries[0];
  if (!first) return "the table has no entries.";
  const profile = editorialProfile(r).id;
  if (profile === "local-currency") return `the table contains ${entries.length} amounts in local currencies. International comparisons require conversion to a common currency.`;
  if (profile === "binary") return `the table contains ${entries.length} observations grouped by their recorded codes.`;
  if (profile === "p-value") return `the table contains ${entries.length} p-values for statistical tests. Use effect sizes to compare the size of the differences.`;
  if (profile === "projection") return `the table contains ${entries.length} projections. The estimates depend on the scenario assumptions, time horizon and populations covered.`;

  const tied = entries[1]?.value === first.value;
  if (profile === "ordinal" || /^(rank( position)?|chart position)$/i.test(r.unit)) {
    return `${first.name} ${tied ? "shares the first position" : "is listed first"} in a table of ${entries.length} entries.`;
  }

  const direction = r.order === "asc" ? "lowest" : "highest";
  const sem = classifySemantics(r);
  const measure = sem.measure;
  const among = `among ${entries.length} ${entries.length === 1 ? "entry" : "entries"} (unit: ${r.unit})`;
  const level = entries.filter((x) => x.value === first.value);
  const names = level.slice(0, 3).map((x) => nameInText(x, r));
  const who = tied ? `${list(names)}${level.length > 3 ? ` and ${level.length - 3} more` : ""}` : nameInText(first, r);
  // Counted things read "the most billionaires, 989", never "the highest billionaires".
  const countable = !!measure && (sem.type === "count" || sem.type === "population") && /s$/.test(measure) && measure !== "population";
  const phrase = countable ? `${r.order === "asc" ? "the fewest" : "the most"} ${measure}` : `the ${direction} ${measure}`;
  return measure ? `${who} ${tied ? "tie for" : "has"} ${phrase}, ${formatValue(r, first.value)}, ${among}.`
    : `${who} ${tied ? "tie for first place" : "comes first"} with ${formatValue(r, first.value)}${r.order === "asc" ? ", the lowest" : ""} ${among}.`;
}

/** A complete answer that retains the metric and period when quoted on its own. */
export function rankingSummary(r: Ranking): string {
  const reference = r.editionYear ? `${r.editionYear} edition, ${period(r)} data` : period(r);
  return `In “${rankingSearchTitle(r)}” (${reference}), ${rankingFinding(r)}`;
}

/** A concise, topic-specific search snippet without repeating a long source definition. */
export function rankingSnippet(r: Ranking): string {
  const text = `${rankingSearchTitle(r)}. In the ${period(r)} data, ${rankingFinding(r)}`;
  if (text.length <= 200) return text;
  return `${text.slice(0, 197).replace(/\s+\S*$/, "").replace(/[.,;:]$/, "")}…`;
}

/** Use the full metric and geographic scope, with redundant unit notation shortened. */
export function rankingSearchTitle(r: Ranking): string {
  const preferred: Record<string,string> = {
    "ai-compute-capacity": "AI Computing Power by Country",
    "generative-ai-users": "Generative AI Adoption by Country",
    "big-mac": "Big Mac Prices by Country",
  };
  return (preferred[r.id] ?? r.title).replace(/,?\s*rank \(1=highest performer\)/i, " ranking");
}
