import countries from "../../data/countries.json" with { type: "json" };
import type { Ranking } from "./types";

// What one row of a ranking *is*: a country, a state, a university, an athlete, a supercomputer, a song… Every sentence that
// names the rows ("the typical athlete", "the lowest of 10 systems", "101 universities") takes its nouns from here, so a list of
// people is never called "countries". Pure and script-importable (scripts/story-audit.mts, scripts/insights-check.mts).
//
// Decided from the ranking's own flags first (scope, multi, entityType), then from its id and title, then from the rows: a list
// without flags whose names are not the countries' own names (athletes, supercomputers) is a list of things in countries.

export type EntityKind =
  | "country"      // one row per country or territory
  | "region"       // a part of one country: state, province, county…
  | "city"
  | "person"
  | "institution"  // universities, colleges
  | "company"      // companies, banks, brands
  | "machine"      // supercomputers, AI models, coding agents
  | "title"        // songs, albums, films, games, TV seasons
  | "product"      // consumer products and editors' picks
  | "place"        // airports, buildings, ports
  | "language"
  | "sector"
  | "other";

export type Entity = {
  kind: EntityKind;
  /** "athlete", "university", "state", "country". */
  one: string;
  /** "athletes", "universities", "states", "countries and territories". */
  many: string;
  /** Rows carry a country code and several rows may share one (cities, universities, athletes): "4 of the 10 athletes are from Kenya". */
  inCountries: boolean;
};

type Rule = { kind: EntityKind; re: RegExp; one: string; many: string };
const e = (kind: EntityKind, re: RegExp, one: string, many: string): Rule => ({ kind, re, one, many });

// Matched against "<id> <title>", first hit wins. Specific before general ("AI supercomputers" before "supercomputers").
const RULES: Rule[] = [
  e("person", /world-athletics|athlet/i, "athlete", "athletes"),
  e("person", /film directors?/i, "director", "directors"),
  e("person", /billionaires\b.*\bpeople|richest people/i, "person", "people"),
  e("machine", /ai supercomputers|largest-clusters/i, "AI supercomputer", "AI supercomputers"),
  e("machine", /top500|hpcg|green500|supercomputer/i, "system", "systems"),
  e("machine", /livebench|ai models\b/i, "model", "models"),
  e("machine", /swe-bench|coding agents/i, "agent", "agents"),
  e("title", /songs|hot-100|hot 100|singles/i, "song", "songs"),
  e("title", /albums?\b/i, "album", "albums"),
  e("title", /\btv\b/i, "TV season", "TV seasons"),
  e("title", /films|movies/i, "film", "films"),
  e("title", /video games|steam games|steamdb/i, "game", "games"),
  e("title", /manga/i, "volume", "volumes"),
  e("product", /consoles/i, "console", "consoles"),
  e("institution", /\bcolleges?\b|ivy league/i, "college", "colleges"),
  e("institution", /universit|interdisciplinary-science|qs-universities/i, "university", "universities"),
  e("company", /\bbanks?\b/i, "bank", "banks"),
  e("company", /\bbrands?\b|car-brands|^cars\b/i, "brand", "brands"),
  e("company", /compan/i, "company", "companies"),
  e("place", /airport|runway/i, "airport", "airports"),
  e("place", /container ports|\bports?\b/i, "port", "ports"),
  e("place", /skyscraper|tallest buildings|buildings/i, "building", "buildings"),
  e("other", /websites/i, "website", "websites"),
  e("other", /natural-gas-prices|by benchmark/i, "benchmark", "benchmarks"),
  e("language", /languages/i, "language", "languages"),
  e("sector", /industr/i, "industry", "industries"),
  e("sector", /sectors?/i, "sector", "sectors"),
  e("city", /\bcities\b|city-population|cities-by/i, "city", "cities"),
];

// Parts of a country, by the word the title uses for them ("Japanese Prefectures by GDP").
const REGION_WORDS: [RegExp, string, string][] = [
  [/states and union territories/i, "state or territory", "states and territories"],
  [/provinces and ict/i, "province", "provinces"],
  [/\bprefectures?\b/i, "prefecture", "prefectures"],
  [/\bcantons?\b/i, "canton", "cantons"],
  [/\bgovernorates?\b/i, "governorate", "governorates"],
  [/\boblasts?\b/i, "oblast", "oblasts"],
  [/\bemirates of\b/i, "emirate", "emirates"],
  [/\blocal authorities\b/i, "local authority", "local authorities"],
  [/\bmunicipalities\b/i, "municipality", "municipalities"],
  [/\bcommunes\b/i, "commune", "communes"],
  [/\blocalities\b/i, "locality", "localities"],
  [/\bplanning areas\b/i, "planning area", "planning areas"],
  [/\bmukims\b/i, "mukim", "mukims"],
  [/\bdepartments\b/i, "department", "departments"],
  [/\bcounties\b/i, "county", "counties"],
  [/\bprovinces?\b/i, "province", "provinces"],
  [/\bdistricts?\b/i, "district", "districts"],
  [/\bstates\b/i, "state", "states"],
];

const PRODUCT: Entity = { kind: "product", one: "pick", many: "picks", inCountries: false };
const cache = new WeakMap<object, Entity>();

/** Country names and aliases by ISO-2 code, for telling a country list from a list of things in countries. */
export type CountryNames = (code: string) => { name: string; aliases?: string[]; independent?: boolean } | undefined;

const byCode = new Map((countries as { code: string; name: string; aliases?: string[]; independent?: boolean }[]).map((c) => [c.code, c]));
const countryNames: CountryNames = (code) => byCode.get(code);

export function rankingEntity(r: Pick<Ranking, "id" | "title" | "scope" | "multi" | "entityType" | "items">, countryOf: CountryNames = countryNames): Entity {
  const hit = cache.get(r);
  if (hit) return hit;
  const out = decide(r, countryOf);
  cache.set(r, out);
  return out;
}

function decide(r: Pick<Ranking, "id" | "title" | "scope" | "multi" | "entityType" | "items">, countryOf: CountryNames): Entity {
  const text = `${r.id} ${r.title}`;
  const withCountry = r.items.length > 0 && r.items.every((i) => i.country);
  const rule = RULES.find((x) => x.re.test(text));
  const fromRule = (x: Rule): Entity => ({ kind: x.kind, one: x.one, many: x.many, inCountries: withCountry && !r.scope });
  if (r.entityType === "language") return { kind: "language", one: "language", many: "languages", inCountries: false };
  if (r.entityType === "sector") return rule?.kind === "sector" ? fromRule(rule) : { kind: "sector", one: "sector", many: "sectors", inCountries: false };
  if (r.entityType === "port") return { kind: "place", one: "port", many: "ports", inCountries: withCountry };
  if (r.entityType === "bank") return { kind: "company", one: "bank", many: "banks", inCountries: withCountry };
  if (r.entityType === "institution") return rule?.kind === "institution" ? fromRule(rule) : { kind: "institution", one: "institution", many: "institutions", inCountries: withCountry };
  if (r.entityType === "product") return rule ? fromRule(rule) : PRODUCT;
  if (r.scope) {
    // Lists inside one country: things (universities, airports, cities) or its administrative parts.
    if (rule && rule.kind !== "sector" && rule.kind !== "language") return { ...fromRule(rule), inCountries: false };
    const word = REGION_WORDS.find(([re]) => re.test(r.title));
    return word ? { kind: "region", one: word[1], many: word[2], inCountries: false } : { kind: "region", one: "region", many: "regions", inCountries: false };
  }
  if (r.multi) return rule ? fromRule(rule) : { kind: "other", one: "entry", many: "entries", inCountries: withCountry };
  // No flags: a country list only if the rows carry the countries' own names (or a recognised alias).
  const named = r.items.filter((i) => {
    const c = i.country ? countryOf(i.country) : undefined;
    return c && (c.name === i.name || c.aliases?.includes(i.name));
  }).length;
  const isCountries = !rule || r.items.length === 0 || named >= 0.6 * r.items.length;
  if (!isCountries) return fromRule(rule!);
  if (r.items.length && named < 0.6 * r.items.length && withCountry) return { kind: "other", one: "entry", many: "entries", inCountries: true };
  const territories = r.items.some((i) => i.country && countryOf(i.country)?.independent === false);
  return { kind: "country", one: "country", many: territories ? "countries and territories" : "countries", inCountries: false };
}

/** One row per country or territory: maps, world-region charts, tiers and country links apply. */
export const isCountryList = (r: Pick<Ranking, "id" | "title" | "scope" | "multi" | "entityType" | "items">) => rankingEntity(r).kind === "country";
