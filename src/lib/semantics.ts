import { rankingEntity } from "./entity.ts";
import type { Ranking } from "./types";

// Semantic Data Classification Engine. A ranking's unit alone cannot say what its numbers mean ("USD" is a burger price,
// a private-investment total and a stock-market valuation), so the type is decided from title, unit, definition and source
// together. Every rule that fires leaves evidence; the confidence is the winner's margin over the runner-up. Charts, insight
// selection, headline vocabulary, the explanation text and recommendations all read this one result. When confidence is
// low, callers fall back to neutral wording instead of guessing a meaning (no LLM, no lookups: pure and script-importable).

export type SemanticType =
  | "product-price" | "investment-flow" | "market-valuation" | "economic-output" | "income" | "wealth"
  | "composite-score" | "index" | "duration" | "population" | "count" | "proportion" | "rate-of-change" | "growth-rate"
  | "physical-measurement" | "geographic-area" | "density" | "consumption" | "production" | "capacity" | "performance"
  | "frequency" | "money-flow" | "net-balance"
  // Values that carry no comparable magnitude: they gate every numeric finding off.
  | "rank-order" | "binary-indicator" | "local-currency-amount" | "projection"
  | "unclassified";

export type Direction = "higher-is-better" | "higher-is-worse" | "neutral";
export type CurrencyBasis = "usd-current" | "usd-constant" | "usd-ppp" | "other-currency" | "local-currency" | "none";

export type Semantics = {
  type: SemanticType;
  unit: string;
  /** country, region inside one country, company, institution… */
  entityType: string;
  stockOrFlow: "stock" | "flow" | "state" | "none";
  /** Summing entries gives a meaningful total (and so a share of it). */
  additive: boolean;
  /** Already a ratio of two quantities (per person, % of something, a rate). */
  ratio: boolean;
  /** Lives on a closed scale (0–100 %, 0–10 score, yes/no). */
  bounded: boolean;
  /** Zero means "none of it", so "A is N× B" can make sense. */
  meaningfulZero: boolean;
  /** "N times as much" is allowed (requires a meaningful zero and a quantity, not a score or a change). */
  relativeComparison: boolean;
  temporalComparison: boolean;
  /** Entries can be set side by side at all (false for amounts in different national currencies). */
  geographicComparison: boolean;
  /** Whether #1 in the sort order is a good outcome. Never assumed: neutral unless the measure says so. */
  direction: Direction;
  currencyBasis: CurrencyBasis;
  perCapita: boolean;
  referencePeriod: string;
  coverage: { entries: number; scope: string };
  /** 0–1. Below LOW_CONFIDENCE, meaning-specific wording is switched off. */
  confidence: number;
  sourceDefinition: string;
  /** What each value is, for sentences: "private AI investment", "stock market value". Null when it cannot be named safely. */
  measure: string | null;
  /** For prices: the thing being priced, as a sentence subject ("A Big Mac"). */
  priced?: string;
  /** The rules that fired, for audit (`npm run insights:check -- --semantics`). */
  evidence: string[];
};

export const LOW_CONFIDENCE = 0.55;

type Rule = { type: SemanticType; re: RegExp; on: "title" | "unit" | "desc" | "all"; w: number; why: string };

// Phrases that describe a price *basis*, not a price: "constant 2021 prices", "PPP", "current US$". Removed before matching.
const PRICE_BASIS = /\((?:constant|current)[^)]*\)|constant \d{4}(?: us\$| usd)? prices|(?:constant|current) prices|real chained \d{4} us\$|\bppp\b|\bcurrent us\$|constant \d{4} us\$/gi;

const RULES: Rule[] = [
  // Shares and changes: the unit decides first.
  { type: "growth-rate", re: /\bgrowth\b|fastest[- ]growing|\bgrow(?:th|ing)\b/, on: "title", w: 6, why: "title names growth" },
  { type: "rate-of-change", re: /inflation|\bchange\b|increase|decrease|decline|deflator/, on: "title", w: 5, why: "title names a change" },
  { type: "proportion", re: /%|percent|\bshare\b|ratio\b|per 100\b(?!,)/, on: "unit", w: 7, why: "unit is a share" },
  { type: "proportion", re: /\bshare\b|\(% of|% of\b|percentage|\brates?\b(?! of growth)/, on: "title", w: 2, why: "title names a share or rate" },
  { type: "proportion", re: /\bratio\b|premium|relative to|to gdp|\bgap\b|dependency|probability|fraction of|proportion of/, on: "title", w: 6, why: "title names a ratio of two quantities" },
  { type: "frequency", re: /per (?:100,000|1,000|10,000|million|100k)\b|per 1,000 (?:people|births)/, on: "all", w: 6, why: "events per population" },
  { type: "density", re: /density|per km²|people\/km|per square/, on: "all", w: 7, why: "per-area measure" },
  // Money, read by what the money is.
  { type: "product-price", re: /\bprices?\b(?! (?:index|level|volatility))|\bcosts? of\b|\bcost\b(?! to)|\bfares?\b|\btariffs?\b/, on: "title", w: 5, why: "title names a price" },
  { type: "product-price", re: /per (?:litre|liter|gallon|kwh|kg|pack|cup|unit|night)\b/, on: "unit", w: 3, why: "unit is a price per item" },
  { type: "investment-flow", re: /\binvestment\b|\binvestors?\b|venture capital|\bfdi\b|\bfunding\b|capital formation|capital raised/, on: "title", w: 6, why: "title names investment" },
  { type: "market-valuation", re: /market cap|market value|stock markets?\b|valuation|most valuable/, on: "title", w: 6, why: "title names market value" },
  { type: "economic-output", re: /\bgdp\b|\bgni\b|gross (?:domestic|national|regional|state) (?:product|income)|value added|economic output|\beconom(?:y|ies)\b|\bgva\b/, on: "title", w: 5, why: "title names output" },
  { type: "income", re: /\bwages?\b|\bsalar(?:y|ies)\b|\bearnings\b|compensation|household income|disposable income|\bpay\b|paid ceos/, on: "title", w: 5, why: "title names income" },
  { type: "wealth", re: /\bwealth\b|net worth|\bassets\b|\breserves\b|natural capital|human capital|produced capital/, on: "title", w: 5, why: "title names a stock of wealth" },
  { type: "money-flow", re: /exports?|imports?|exporters|importers|remittance|receipts|payments|spending|expenditure|revenue|sales|budget|\baid\b|transfers|savings|credit|debt|liabilities|consumers?\b|grossing|inventories|taxes|subsidies/, on: "title", w: 3, why: "title names a money flow" },
  { type: "net-balance", re: /\bnet\b|balance|surplus|deficit/, on: "title", w: 4, why: "title names a net balance" },
  // Scores and indices.
  { type: "composite-score", re: /\bscore\b|rating|\bpoints\b|scale|(?:0|1)[–-](?:5|6|7|10|100)\b/, on: "unit", w: 5, why: "unit is a score" },
  { type: "composite-score", re: /\bscores?\b|rating|ranking points|\bassessment\b|\bperformance index\b/, on: "title", w: 3, why: "title names a score" },
  { type: "index", re: /\bindex\b|\bindicator\b|\bestimate\b|deflator|volatility|\bmetric\b/, on: "title", w: 4, why: "title names an index" },
  { type: "count", re: /^number of\b(?!.*\bper\b)/, on: "title", w: 5, why: "title is a count" },
  // "indicator value" is a World Bank placeholder unit, not a sign of an index: it is on teacher counts and forest hectares too.
  { type: "index", re: /^index|\bindex\b/, on: "unit", w: 3, why: "unit is an index" },
  // Time.
  { type: "duration", re: /^(?:years?|days|hours|months|minutes|weeks)(?: of [a-z ]+)?$/, on: "unit", w: 5, why: "unit is a span of time" },
  { type: "duration", re: /life expectancy|duration|lifespan|time (?:required|to)\b|\btime\b(?! of all)|waiting|maturity|schooling|years of|starting age|(?<!population, )\bage\b(?!s? \d| population)/, on: "title", w: 3, why: "title names a duration or age" },
  // People and things.
  { type: "population", re: /\bpeople\b|\bpersons\b|population|inhabitants|residents|\bmillion$|thousand people/, on: "unit", w: 4, why: "unit counts people" },
  { type: "population", re: /population|refugees|migrants|asylum|in need of|speakers|\bworkers\b|labou?r force|millionaires|billionaires|students|users\b/, on: "title", w: 4, why: "title names a group of people" },
  { type: "count", re: /^(?:[a-z0-9-]+ )?(?:systems|clusters|models|centers|centres|laureates|companies|vehicles|objects|homicides|universities|sites|medals|units|deaths|cases|patents|papers|publications|airports|ports|records|languages|streams|views|visits|nights|arrivals|robots|satellites|ships|works|copies|copies sold|views|count)\b/, on: "unit", w: 4, why: "unit counts things" },
  { type: "count", re: /\bmost\b|number of|\bcount\b|how many|laureates|medals|sites/, on: "title", w: 1, why: "title asks how many" },
  { type: "physical-measurement", re: /\bmetres?\b|\bmeters?\b|^m$|\bfeet\b|°c|celsius|fahrenheit|\bkg\b(?! per)|\btonnes?\b|\bmm\b|\bcm\b|(?<!passenger-)\bkm\b(?!²)|carats|µg\/m³|kilograms/, on: "unit", w: 4, why: "unit is a physical quantity" },
  { type: "physical-measurement", re: /height|tallest|elevation|longest|length|deepest|temperature|heaviest|pollution|rainfall|depth/, on: "title", w: 3, why: "title names a physical property" },
  { type: "geographic-area", re: /km²|square kilomet|hectares|\bacres\b/, on: "unit", w: 5, why: "unit is an area" },
  { type: "geographic-area", re: /\barea\b|land area|forest area|largest countries$|territory size|coastline/, on: "title", w: 3, why: "title names an area" },
  { type: "consumption", re: /consumption|consum|\buse\b|\busage\b|demand|per adult|intake|drinkers|\bsupply per/, on: "title", w: 4, why: "title names consumption" },
  { type: "production", re: /production|producers?|\boutput\b(?! per)|generation|harvest|\bmined\b|manufactur|emitters|emissions|\bmakers\b|waste generated|\bwaste\b/, on: "title", w: 4, why: "title names production" },
  { type: "capacity", re: /capacity|megawatts|\bmw\b|\bgw\b|h100|computing power|throughput|\bteus?\b|installed/, on: "all", w: 4, why: "names a capacity" },
  { type: "performance", re: /speed|mbps|flop\/?s|efficien|per watt|\bfastest\b(?!.*growing)|\bperformance\b|productivity|per worker/, on: "all", w: 4, why: "names a performance measure" },
  { type: "frequency", re: /passengers?|tourist|visitors|arrivals|\btrips\b|\bper (?:year|day|week)\b(?!.*barrels)|incidents|outbreaks/, on: "title", w: 3, why: "title names recurring events" },
  // Units that name the thing counted, and definitions that say what a company list is ranked by.
  { type: "count", re: /^citations$|\bstudents\b|\bchildren\b|\bhouseholds\b|\bplayers\b/, on: "unit", w: 5, why: "unit counts people or works" },
  { type: "performance", re: /citations per work|citedness/, on: "all", w: 6, why: "average citation intensity" },
  { type: "frequency", re: /\bpassengers?\b|passenger movements/, on: "unit", w: 5, why: "unit counts passenger trips" },
  { type: "proportion", re: /admission rate|\brate$/, on: "unit", w: 5, why: "unit is a rate" },
  { type: "money-flow", re: /by (?:annual )?revenue|annual revenue/, on: "desc", w: 5, why: "definition ranks by revenue" },
  // A definition that says it counts ("refers to the total number of teachers"), with no per-population or per-area basis.
  { type: "count", re: /^(?![^.]*\bper\b)[^.]*\b(?:refers to|is|are) the (?:total )?number of\b/, on: "desc", w: 5, why: "definition counts things" },
  { type: "market-valuation", re: /by market (?:cap|value)/, on: "desc", w: 5, why: "definition ranks by market value" },
  { type: "composite-score", re: /test scores?|harmonized/, on: "title", w: 5, why: "title names test scores" },
  { type: "duration", re: /years of school|median age|mean age|expected years/, on: "title", w: 5, why: "title names years or an age" },
];

// Words in the title that mark "more is worse" and "more is better". Anything else stays neutral: #1 is only the first row.
// Debt, deficits, inflation and displacement (host or origin?) are left neutral: how much is too much depends on the economy, and a debt *asset* is not harm.
const WORSE = /homicide|murder|death|mortality|poverty|unemploy|emission|pollution|crime|stunting|undernourish|obesity|suicide|corruption risk|hunger|disaster|conflict|accidents|smok|malaria|hiv|tuberculosis|wasting|inequality|gini|out-of-school|child marriage|violence|dropout|vulnerab|risk index|waste\b|loss\b/;
// A harm word inside a response to it ("the law addresses domestic violence", "firms tracking their emissions", "countries
// hosting refugees", plastic waste traded) does not make more of the measure worse: such titles stay neutral.
const RESPONSE = /\bratio of\b|(?<!rule of )\blaw\b|waste (?:exports|imports)|legislation|enforce|services|mechanism|\bplan\b|strategy|polic(?:y|ies)|rating|monitor|tracking|cutting|reduc|standards|hosting|awareness|access to justice|management/;
/** Ranks where 1 is the best performer: a larger value is a worse position whatever the measure. */
const BEST_IS_ONE = /1\s*=\s*highest|1=highest/;
const BETTER = /happiness|freedom|literacy|life expectancy|human development|innovation|competitiveness|ease of|performance index|press freedom|\bpeace\b|democracy|rule of law|safety|access to|internet speed|\bsharp rating/;

/** Explicit decisions for rankings whose title alone misleads a rule, plus nicer measure nouns for headline subjects. */
const OVERRIDES: Record<string, Partial<Pick<Semantics, "type" | "measure" | "priced" | "direction" | "stockOrFlow">>> = {
  "wbx-ag-lnd-frls-ha": { stockOrFlow: "flow" },
  "wbx-ag-lnd-pfls-ha": { stockOrFlow: "flow" },
  "big-mac": { type: "product-price", measure: "Big Mac price", priced: "A Big Mac" },
  "gasoline": { type: "product-price", measure: "gasoline price", priced: "Gasoline" },
  "ai-private-investment": { type: "investment-flow", measure: "private AI investment" },
  "stock-market-cap": { type: "market-valuation", measure: "stock market value" },
  "stock-market-cap-gdp": { type: "proportion", measure: "stock market value relative to GDP" },
  "gdp-nominal": { type: "economic-output", measure: "nominal GDP" },
  "gdp-ppp": { type: "economic-output", measure: "GDP at purchasing-power parity" },
  "gdp-per-capita": { type: "economic-output", measure: "GDP per person" },
  "gdp-per-capita-ppp": { type: "economic-output", measure: "GDP per person (PPP)" },
  "oil-production": { type: "production", measure: "oil production" },
  "oil-reserves": { type: "wealth", measure: "proven oil reserves" },
  "foreign-reserves": { type: "wealth", measure: "foreign exchange reserves" },
  "military-spending-total": { type: "money-flow", measure: "military spending" },
  "best-selling-video-game-consoles": { type: "count", measure: "console sales" },
  "spotify-most-streamed-albums": { type: "count", measure: "Spotify streams" },
  "customs-export-time": { type: "duration", measure: "export clearance time", direction: "higher-is-worse" },
  "billionaires": { type: "population", measure: "billionaires" },
  "millionaires": { type: "population", measure: "millionaires" },
  "population": { type: "population", measure: "population" },
  "data-centers": { type: "count", measure: "data centers" },
  "ai-supercomputers": { type: "count", measure: "AI supercomputers" },
  "ai-compute-capacity": { type: "capacity", measure: "AI computing power" },
  "ai-cluster-power": { type: "capacity", measure: "AI supercomputer power draw" },
  "ai-job-postings": { type: "proportion", measure: "share of job postings asking for AI skills" },
  "nobel-laureates": { type: "count", measure: "Nobel laureates" },
  "electricity-per-capita": { type: "consumption", measure: "electricity use per person" },
  "happiness": { type: "composite-score", measure: "life-evaluation score", direction: "higher-is-better" },
  "corruption-perceptions": { type: "composite-score", measure: "perceived public-sector integrity score", direction: "higher-is-better" },
  "inflation": { type: "rate-of-change", measure: "inflation", direction: "neutral" },
  "unemployment": { type: "proportion", measure: "unemployment rate", direction: "higher-is-worse" },
  "import-reserve-cover": { type: "duration", measure: "import cover of reserves" },
  "internet-speed-fixed": { type: "performance", measure: "median fixed-broadband download speed" },
  "internet-speed-mobile": { type: "performance", measure: "median mobile download speed" },
  "population-growth": { type: "growth-rate", measure: "population growth" },
  "imf-credit-outstanding": { type: "wealth", measure: "IMF credit outstanding", direction: "neutral" },
  "us-college-endowment": { type: "wealth", measure: "endowment" },
  "wb-stocks-traded-total-value": { type: "money-flow", measure: "value of stocks traded" },
  "wbx-gfdd-si-01": { type: "index" },
  // Measure names only (the type is still classified): how these lists read in sentences.
  "arms-exports": { measure: "arms exports" },
  "arms-imports": { measure: "arms imports" },
  "current-account-balance": { measure: "current-account balance" },
  "current-account-gdp": { measure: "current-account balance relative to GDP" },
  "elderly-population-count": { measure: "number of people aged 65 and over" },
  "exports-gdp": { measure: "exports relative to GDP" },
  "fdi-outflows": { measure: "outward foreign direct investment" },
  "gdp-growth": { measure: "GDP growth" },
  "gun-homicide-count": { measure: "gun homicides" },
  "ict-service-export-share": { measure: "ICT share of service exports" },
  "ict-services-exports": { measure: "IT and software services exports" },
  "imports-gdp": { measure: "imports relative to GDP" },
  "internet-users": { measure: "share of people online" },
  "math-scores": { measure: "PISA math score" },
  "merchandise-exports": { measure: "merchandise exports" },
  "merchandise-imports": { measure: "merchandise imports" },
  "oas-gun-homicide-rate-2024": { measure: "gun homicide rate" },
  "oas-gun-homicides-2024": { measure: "gun homicides" },
  "older-population": { measure: "share of people aged 65 and over" },
  "press-freedom-index": { measure: "press freedom score" },
  "refugees-hosted": { measure: "refugees hosted" },
  "refugees-origin": { measure: "refugees originating there" },
  "remittances-gdp": { measure: "remittances relative to GDP" },
  "renewable-electricity": { measure: "renewable share of electricity" },
  "service-exports-bop": { measure: "service exports" },
  "trade-openness": { measure: "trade relative to GDP" },
  "urban-population-growth": { measure: "urban population growth" },
  "urban-population": { measure: "urban share of the population" },
  "working-age-population": { measure: "working-age population" },
  "working-age-share": { measure: "working-age share of the population" },
  "youth-share": { measure: "share of children under 15" },
  "global-innovation-index": { measure: "Global Innovation Index score" },
  "human-capital-education": { measure: "education human-capital score" },
  "human-capital-health": { measure: "health human-capital score" },
  "innovation-human-capital-research": { measure: "GII human capital and research score" },
  "innovation-knowledge-technology": { measure: "GII knowledge and technology output score" },
  "generative-ai-users": { measure: "generative AI use" },
  "neither-working-nor-studying": { measure: "share of youth neither working nor studying" },
  "gni-per-capita-atlas": { type: "economic-output", measure: "national income per person" },
};

const TERRITORY_SCOPE = (r: Ranking) => (r.scope ? `${rankingEntity(r).many} in ${r.scope}` : rankingEntity(r).inCountries ? `${rankingEntity(r).many} in several countries` : rankingEntity(r).many);

function currencyBasis(r: Ranking, text: string): CurrencyBasis {
  if (/\blcu\b|local currency/.test(text)) return "local-currency";
  if (/\bppp\b|purchasing power/.test(text)) return "usd-ppp";
  if (/usd|us\$|\$/.test(text) || r.prefix.includes("$")) return /constant|real chained|real\b|inflation-adjusted/.test(text) ? "usd-constant" : "usd-current";
  if (/€|eur\b|£|gbp|¥|jpy|chf|cad|aud/.test(text) || /[€£¥]/.test(r.prefix)) return "other-currency";
  return "none";
}

const MEASURE_HEAD = /\b(?:investment|production|consumption|use|spending|output|growth|inflation|ownership|exports|imports|emissions|reserves|capacity|speed|prices?|rates?|income|wealth|value|supply|demand|coverage|density|productivity|expectancy|power|debt|remittances|enrollment|access|literacy|fertility|unemployment|mortality)$/i;

/** A measure noun from a short, plain title ("Largest Oil Producers" → null; "Private Investment in AI by Country" → "private investment in AI"). */
function nounFromTitle(title: string): string | null {
  // Database-style titles ("Population ages 55-59, female", "WBL: …", long colons) cannot be turned into a clean phrase.
  if (title.length > 60 || /[:;,(]|—|–/.test(title) || /\b(?:ages?|female|male|quintile|interpolated)\b/i.test(title)) return null;
  const t = title.replace(/\b(?:by country|around the world|worldwide|in the world|globally|countries with the|countries with|countries by|world'?s|the)\b/gi, " ")
    .replace(/^\s*(?:largest|biggest|highest|lowest|most|least|top|best|fastest|longest|richest)\s+/i, "").replace(/\s+/g, " ").trim();
  if (!t || t.split(" ").length > 6 || /^(?:largest|highest|most)\b/i.test(t)) return null;
  // Only phrases that end on the thing measured ("… investment", "… ownership"); entity lists ("arms exporters") are not measures.
  if (!MEASURE_HEAD.test(t)) return null;
  // Keep acronyms (AI, GDP, CO2) and proper nouns' capitals only on known acronyms.
  // One value per entry: "gun homicide rates" → "gun homicide rate".
  return t.split(" ").map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ").replace(/\b(rate|price|value|speed)s$/, "$1");
}

const cache = new WeakMap<Ranking, Semantics>();

export function classifySemantics(r: Ranking): Semantics {
  const hit = cache.get(r);
  if (hit) return hit;
  const s = classify(r);
  cache.set(r, s);
  return s;
}

function classify(r: Ranking): Semantics {
  const title = r.title.toLowerCase();
  const unit = r.unit.toLowerCase();
  const desc = (r.desc ?? "").toLowerCase();
  const all = `${title} ${unit} ${desc} ${r.source.name.toLowerCase()}`;
  const fields = { title: title.replace(PRICE_BASIS, " "), unit: unit.replace(PRICE_BASIS, " "), desc: desc.replace(PRICE_BASIS, " "), all: all.replace(PRICE_BASIS, " ") };
  const evidence: string[] = [];
  const o = OVERRIDES[r.id];

  // Hard gates first: these decide what may be computed at all, so they win outright.
  let type: SemanticType | undefined;
  let confidence = 1;
  if (unit === "yes/no (1=yes)" || /1\s*=\s*(?:yes|banking crisis).*0\s*=\s*(?:no|none)/.test(all)) { type = "binary-indicator"; evidence.push("coded yes/no"); }
  else if (/\blcu\b|local currency/.test(`${title} ${unit}`)) { type = "local-currency-amount"; evidence.push("amounts in national currencies"); }
  else if (/projection|projected|scenario/.test(title)) { type = "projection"; evidence.push("modelled projection"); }
  else if (/^((world )?rank( position)?|chart position|1=highest performer|average league-table position)$/.test(unit) || r.prefix === "#" || /\brank\b/.test(title) && /rank|performer/.test(unit)) { type = "rank-order"; evidence.push("values are positions"); }
  else if (o?.type) { type = o.type; evidence.push("editorial override"); }
  // Women, Business and the Law: legal-framework codes and 0–100 assessments of laws, not measured outcomes.
  else if (/^wbl:/.test(title) && !/%/.test(unit)) { type = "composite-score"; evidence.push("WBL legal assessment"); }
  // A test statistic, not a property of the country: nothing about it reads as more or less of something.
  else if (/^p-value/.test(title)) { type = "unclassified"; confidence = 0.3; evidence.push("statistical test value"); }

  if (!type) {
    const scores = new Map<SemanticType, number>();
    for (const rule of RULES) if (rule.re.test(fields[rule.on])) {
      scores.set(rule.type, (scores.get(rule.type) ?? 0) + rule.w);
      evidence.push(`${rule.type}: ${rule.why}`);
    }
    // Percentages are shares unless the title names a change; changes and growth absorb the unit's % evidence.
    if ((scores.get("growth-rate") ?? 0) || (scores.get("rate-of-change") ?? 0)) scores.delete("proportion");
    // "Job change" counted in jobs is a signed difference, not a rate.
    if (scores.has("rate-of-change") && !/%|percent|index|deflator/.test(unit + title)) { scores.set("net-balance", (scores.get("net-balance") ?? 0) + (scores.get("rate-of-change") ?? 0)); scores.delete("rate-of-change"); }
    // A "score" or "index" in the unit dominates topic words in the title ("Logistics performance index: Overall score").
    const ranked = [...scores].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const [best, second] = ranked;
    if (!best || best[1] < 3) { type = "unclassified"; confidence = best ? 0.3 : 0; }
    else {
      type = best[0];
      confidence = Math.min(0.98, best[1] / (best[1] + (second?.[1] ?? 0)) * Math.min(1, best[1] / 5) + 0.15);
    }
  }

  // The basis is read from title, unit and source, not the description: "a look at purchasing power" in a definition is not a PPP conversion.
  const basis = currencyBasis(r, `${title} ${unit} ${r.source.name.toLowerCase()}`);
  const perCapita = /per (?:capita|person|head|adult|worker|inhabitant)/.test(`${title} ${unit}`);
  const isPct = /%|percent/.test(unit) || r.suffix.includes("%");
  // "barrels per day" and "TWh per year" name the period of a total; any other "per" makes the unit a ratio.
  const unitNoPeriod = unit.replace(/\bper (?:day|year|month)\b/g, "");
  const ratio = perCapita || isPct || /\bper\b|ratio|rate\b/.test(unitNoPeriod) || ["proportion", "density", "frequency", "growth-rate", "rate-of-change", "composite-score", "index", "performance", "product-price"].includes(type);
  const bounded = type === "binary-indicator" || (isPct && !/of gdp|of imports|of exports|growth|change/.test(`${title} ${unit}`)) || /\(?(?:0|1)[–-](?:5|6|7|10|100)\)?|scale 0-100/.test(unit);
  const gated = ["rank-order", "binary-indicator", "local-currency-amount", "projection"].includes(type);
  const changeLike = type === "growth-rate" || type === "rate-of-change" || type === "net-balance";
  const scoreLike = type === "composite-score" || type === "index" || type === "rank-order";
  const meaningfulZero = !gated && !changeLike && !scoreLike && !/celsius|fahrenheit|°/.test(unit);
  // Additive: a total of a quantity (not a ratio, not per person, not a price), so a share of the listed sum means something.
  const additiveTypes: SemanticType[] = ["investment-flow", "market-valuation", "economic-output", "wealth", "population", "count", "consumption", "production", "capacity", "money-flow", "geographic-area", "frequency"];
  const additive = additiveTypes.includes(type) && !ratio && !perCapita;
  const defaultStockOrFlow: Semantics["stockOrFlow"] = ["market-valuation", "wealth", "population", "count", "geographic-area"].includes(type) ? "stock"
    : ["investment-flow", "economic-output", "income", "consumption", "production", "money-flow", "frequency", "net-balance"].includes(type) ? "flow"
      : type === "unclassified" || gated ? "none" : "state";
  const titled: Direction = RESPONSE.test(title) ? "neutral" : WORSE.test(title) ? "higher-is-worse" : BETTER.test(title) ? "higher-is-better" : "neutral";
  const direction: Direction = o?.direction ?? (BEST_IS_ONE.test(`${title} ${unit}`) && titled === "higher-is-better" ? "higher-is-worse" : titled);
  const measure = confidence >= LOW_CONFIDENCE ? o?.measure ?? (gated ? null : nounFromTitle(r.title)) : o?.measure ?? null;
  return {
    type, unit: r.unit,
    entityType: r.scope ? "region" : r.entityType ?? (r.multi ? "entity" : "country"),
    stockOrFlow: o?.stockOrFlow ?? defaultStockOrFlow, additive, ratio, bounded, meaningfulZero,
    relativeComparison: meaningfulZero && !changeLike && confidence >= LOW_CONFIDENCE && basis !== "local-currency",
    temporalComparison: type !== "rank-order",
    geographicComparison: type !== "local-currency-amount",
    direction, currencyBasis: basis, perCapita,
    referencePeriod: r.editionYear && r.editionYear !== r.year ? `${r.editionYear} edition, ${r.asOf ?? r.year} data` : String(r.asOf ?? r.year),
    coverage: { entries: r.items.length, scope: TERRITORY_SCOPE(r) },
    confidence: Math.round(confidence * 100) / 100,
    sourceDefinition: r.desc,
    measure, priced: o?.priced,
    evidence,
  };
}

/** Plain-language name of the type, for the methodology block. */
export const SEMANTIC_LABEL: Record<SemanticType, string> = {
  "product-price": "Price of a product", "investment-flow": "Investment flow", "market-valuation": "Market valuation",
  "economic-output": "Economic output", income: "Income", wealth: "Wealth or accumulated stock", "composite-score": "Composite score",
  index: "Index", duration: "Duration or age", population: "Number of people", count: "Count", proportion: "Share or proportion",
  "rate-of-change": "Rate of change", "growth-rate": "Growth rate", "physical-measurement": "Physical measurement",
  "geographic-area": "Area", density: "Density", consumption: "Consumption", production: "Production", capacity: "Capacity",
  performance: "Performance", frequency: "Frequency of events", "money-flow": "Money flow", "net-balance": "Net balance",
  "rank-order": "Rank order", "binary-indicator": "Yes/no indicator", "local-currency-amount": "Amount in national currency",
  projection: "Projection", unclassified: "Measure",
};

/**
 * What the numbers may and may not be used for. The insight engine asks this before building a finding, and the check
 * script asserts no shown sentence breaks it.
 */
export function analysisPolicy(s: Semantics) {
  const gated = ["rank-order", "binary-indicator", "local-currency-amount", "projection"].includes(s.type);
  return {
    /** "A is N times B". */
    multiples: s.relativeComparison,
    /** "the top 3 hold X% of the total". */
    shareOfTotal: s.additive && !gated,
    /** Leader vs the typical entry. */
    medianComparison: !gated,
    regional: !gated && s.geographicComparison,
    /** Words like "best"/"worst" are allowed only when the direction is known. */
    valueJudgement: s.direction !== "neutral" && s.confidence >= LOW_CONFIDENCE,
  };
}

/**
 * One or two definitional sentences on how to read this kind of number: what it is, what it is not, and whether first place
 * is a good outcome. Definitional only (true of the type, never a claim about a country), so no source beyond the dataset's
 * own metadata is needed. Empty when the classification is not confident: a wrong explanation is worse than none.
 */
/** `many`: what the rows are ("countries", "universities"), for the size caveat on counts. */
export function semanticReading(s: Semantics, many = "countries"): string {
  if (s.confidence < LOW_CONFIDENCE || s.type === "unclassified") return "";
  const money = s.currencyBasis === "usd-constant" ? " Amounts are in inflation-adjusted US dollars."
    : s.currencyBasis === "usd-ppp" ? " Amounts are adjusted for differences in price levels (purchasing-power parity)."
      : s.currencyBasis === "usd-current" && !["proportion", "growth-rate", "rate-of-change"].includes(s.type) ? " Amounts are in current US dollars at market exchange rates." : "";
  const what: Partial<Record<SemanticType, string>> = {
    "product-price": "This is the price of one product in each place. A higher price is not better or worse in itself, and it does not measure affordability, which also depends on income.",
    "investment-flow": "This is money invested during the period (a flow). It is not the value of the companies invested in, nor what they earn.",
    "market-valuation": "This is a market valuation at one point in time (a stock). It is not revenue, profit or the size of the economy.",
    "economic-output": s.perCapita ? "This is economic output divided by population: an average, not the income of a typical resident." : "This is the value of production during the year (a flow). It measures the size of an economy, not how well-off its residents are.",
    income: "This is income received during a period. It is different from wealth, which is what is owned.",
    wealth: "This is an accumulated stock at one point in time, not an amount earned or produced each year.",
    "composite-score": "This is a score on the publisher’s own scale. Gaps are in points: twice the score does not mean twice as much of anything.",
    index: "This is an index on the publisher’s scale. Compare differences in points; ratios between index values have no meaning.",
    duration: "This is a length of time.",
    population: `This counts people. Larger ${many} tend to have more, so the order largely reflects size; per-person figures answer a different question.`,
    count: `This is a count. Larger ${many} tend to have more, so the order partly reflects size.`,
    proportion: "This is a share of a stated base. Gaps between shares are in percentage points, and a high share is not necessarily a large absolute amount.",
    "growth-rate": "This is growth relative to the previous level. A high rate can come from a small base and says nothing about the level itself.",
    "rate-of-change": "This is a rate of change over the period, not a level: a high value means fast change, not a high amount.",
    "physical-measurement": "This is a physical measurement.",
    "geographic-area": s.stockOrFlow === "flow" ? "This is the area affected during the reporting period." : "This is an area. It says nothing about how many people live there or how the land is used.",
    density: "This is an amount per unit of area, so places of very different size can be compared.",
    consumption: "This is an amount consumed during a period.",
    production: "This is an amount produced during a period (a flow), not reserves or capacity.",
    capacity: "This is capacity — what can be produced or processed — not what is actually used.",
    performance: "This is a performance measure under the source’s test conditions.",
    frequency: "This is a rate of events relative to population, so places of different size can be compared.",
    "money-flow": "This is money moving during the period (a flow), not an accumulated balance.",
    "net-balance": "This is a net figure: one flow minus another. Values below zero are meaningful, not missing.",
  };
  // "First place is not necessarily best" is stated once, under Ranking direction; here only the case where it is the worst.
  const order = s.direction === "higher-is-worse" ? " Here a higher value is the worse outcome, so first place is not an achievement." : "";
  const base = what[s.type];
  return base ? `${base}${money}${order}` : "";
}
