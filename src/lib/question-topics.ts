// The hand-written half of the question graph (src/lib/question-graph.ts): for each well-known ranking, the question it
// answers, the question it raises about any one country, and the subjects it makes a reader think of next — in the order a
// reader would ask. Rankings not listed here use the computed edges of src/lib/narrative-graph.ts.
// `{c}` is the country's name as it reads inside a sentence ("the United States"). Links say "worth asking next", never
// "causes". Every id must resolve to a published world country ranking (checked by scripts/question-graph-check.mts).

/**
 * The question the page's own answer raises first: it starts from what the reader has just learned (who is #1 here) and asks
 * what that leaves open, never the same thing again. Each kind is answered from published rows only:
 *   leader   #1 of another ranking of the same subject   total GDP → the largest per person
 *   bottom   the other end of this list, below zero      inflation → where prices fell the most
 *   within   this list's entries of at least `min`, by another ranking   big oil producers → the greenest electricity
 *   derived  a division of two rankings (DERIVED in question-graph.ts) that does not start from this one
 */
export type Lead =
  | { kind: "leader"; to: string; tag: string; ask: string; note?: string }
  | { kind: "bottom"; tag: string; ask: string; /** "prices fell in {k} of {n}" */ says: string; note?: string }
  | { kind: "within"; to: string; min: number; tag: string; ask: string; /** Who is compared: "countries that pump at least …" */ group: string; note?: string }
  | { kind: "derived"; id: string };

export type Topic = {
  /** Small label on the question card. */
  tag: string;
  /** The question the ranking itself answers (its #1). */
  ask: string;
  /** The question about one country. */
  of: string;
  /** `of` asks whether the country is near the top: the answer opens with Yes / Not quite / No. */
  top?: true;
  /** What the figure is, when its name alone can mislead. */
  note?: string;
  /** The unit as a reader should see it, where the stored one is a database label. */
  unit?: string;
  lead?: Lead;
  to: string[];
};

export const TOPICS: Record<string, Topic> = {
  // Prices and income
  "big-mac": { tag: "Prices", ask: "Where is a Big Mac most expensive?", of: "What does a Big Mac cost in {c}?",
    to: ["gdp-per-capita", "inflation", "gasoline", "wdi-pa-nus-gdp-pli", "gdp-per-capita-ppp"] },
  gasoline: { tag: "Prices", ask: "Which country has the most expensive gasoline?", of: "What does gasoline cost in {c}?",
    note: "Pump prices include taxes and subsidies.", to: ["oil-production", "gdp-per-capita", "ev-market-share", "inflation", "big-mac"] },
  "wdi-pa-nus-gdp-pli": { tag: "Cost level", ask: "Which country has the highest price level overall?", of: "Is everything else expensive in {c} too?", top: true, unit: "United States = 100",
    note: "The overall price level of the economy, with the United States set to 100.", to: ["gdp-per-capita-ppp", "big-mac", "inflation", "household-spending-per-capita-ppp"] },
  inflation: { tag: "Speed of change", ask: "Which country has the highest inflation?", of: "Are prices also rising fast in {c}?", top: true,
    note: "Inflation is how fast prices change, not how high they are.",
    lead: { kind: "bottom", tag: "The other end", ask: "Where did prices fall the most?", says: "prices fell in {k} of the {n} countries", note: "Change in consumer prices over the year." },
    to: ["gdp-growth", "big-mac", "unemployment", "government-debt", "broad-money-growth"] },
  "gdp-per-capita": { tag: "Income", ask: "Which country has the highest GDP per person?", of: "Is {c} also among the richest per person?", top: true,
    note: "GDP per person is output per person, not what people take home.",
    lead: { kind: "leader", to: "gdp-per-capita-ppp", tag: "Buying power", ask: "Which country is the richest once local prices are counted?", note: "The same GDP per person, adjusted for what a dollar buys locally." },
    to: ["gdp-per-capita-ppp", "happiness", "big-mac", "output-per-worker", "corruption-perceptions", "gdp-nominal"] },
  "gdp-per-capita-ppp": { tag: "Buying power", ask: "Which country has the highest GDP per person once local prices are counted?", of: "How far does income in {c} really go?",
    note: "The same GDP per person, adjusted for what a dollar buys locally.", to: ["household-spending-per-capita-ppp", "gdp-per-capita", "happiness", "wdi-pa-nus-gdp-pli"] },
  "household-spending-per-capita-ppp": { tag: "Living standard", ask: "In which country do households spend the most per person?", of: "How much do households in {c} actually spend?",
    note: "Household spending per person, adjusted for local prices.", to: ["happiness", "gdp-per-capita-ppp", "domestic-savings-gdp", "big-mac"] },
  "output-per-worker": { tag: "Productivity", ask: "Which country’s workers produce the most?", of: "How much does each worker in {c} produce?",
    note: "GDP per person employed, adjusted for local prices.", to: ["gdp-per-capita", "labor-force-participation", "generative-ai-users", "global-innovation-index"] },
  "domestic-savings-gdp": { tag: "Saving", ask: "Which country saves the biggest share of its GDP?", of: "How much of its GDP does {c} save?", to: ["government-debt", "investment-gdp", "gdp-growth", "household-spending-per-capita-ppp"] },

  // Size and growth
  "gdp-nominal": { tag: "Economic size", ask: "Which country has the largest economy?", of: "How big is the economy of {c}?",
    lead: { kind: "leader", to: "gdp-per-capita", tag: "Per person", ask: "Which country has the largest economy per person?", note: "GDP per person is output per person, not what people take home." },
    to: ["gdp-per-capita", "gdp-ppp", "gdp-growth", "stock-market-cap", "military-spending-total"] },
  "gdp-ppp": { tag: "Economic size", ask: "Which economy is the largest at local prices?", of: "How big is the economy of {c} at local prices?",
    note: "Purchasing-power GDP counts what output would cost at common prices.",
    lead: { kind: "leader", to: "gdp-per-capita-ppp", tag: "Per person", ask: "Which economy is the largest per person, at the same local prices?" },
    to: ["gdp-nominal", "gdp-per-capita-ppp", "population", "gdp-growth"] },
  "gdp-growth": { tag: "Growth", ask: "Which economy is growing the fastest?", of: "Is the economy of {c} also growing fast?", top: true, to: ["gdp-per-capita", "investment-gdp", "population-growth", "inflation", "unemployment"] },
  "investment-gdp": { tag: "Investment", ask: "Which country invests the biggest share of its GDP?", of: "How much of its GDP does {c} invest?", to: ["gdp-growth", "domestic-savings-gdp", "fdi-inflows"] },
  "fdi-inflows": { tag: "Investment", ask: "Which country draws the most foreign investment?", of: "How much foreign investment does {c} draw?", to: ["corruption-perceptions", "gdp-nominal", "exports-gdp", "stock-market-cap"] },
  "exports-gdp": { tag: "Trade", ask: "Which economy depends most on exports?", of: "How much does {c} depend on exports?",
    note: "Re-exports can push this above 100% of GDP in trading hubs.", to: ["merchandise-exports", "gdp-per-capita", "fuel-export-share", "gdp-growth"] },
  "merchandise-exports": { tag: "Trade", ask: "Which country exports the most goods?", of: "How much does {c} export?",
    lead: { kind: "leader", to: "exports-gdp", tag: "Next to GDP", ask: "Which economy depends most on what it sells abroad?", note: "Goods and services, as a share of GDP. Re-exports can push this above 100% in trading hubs." },
    to: ["exports-gdp", "gdp-nominal", "fuel-export-share", "vehicle-production"] },
  "fuel-export-share": { tag: "Trade", ask: "Which country’s exports lean most on fuel?", of: "How much of what {c} exports is fuel?", to: ["oil-production", "gasoline", "renewable-electricity", "gdp-per-capita"] },
  "government-debt": { tag: "Public debt", ask: "Which government owes the most next to its economy?", of: "Is the government of {c} also deep in debt?", top: true,
    note: "Debt as a share of GDP, not in money.", to: ["gdp-growth", "inflation", "older-population", "military-spending", "gdp-nominal"] },
  "broad-money-growth": { tag: "Money", ask: "Where is the money supply growing the fastest?", of: "Is the money supply also growing fast in {c}?", top: true, to: ["inflation", "government-debt", "gdp-growth"] },

  // Wealth and markets
  billionaires: { tag: "Wealth", ask: "Which country has the most billionaires?", of: "How many billionaires does {c} have?",
    lead: { kind: "derived", id: "calc-millionaires-share" },
    to: ["gdp-nominal", "millionaires", "stock-market-cap", "gdp-per-capita", "happiness"] },
  millionaires: { tag: "Wealth", ask: "Which country has the most millionaires?", of: "How many millionaires does {c} have?",
    lead: { kind: "derived", id: "calc-billionaires-per-person" },
    to: ["billionaires", "population", "gdp-per-capita", "stock-market-cap"] },
  "stock-market-cap": { tag: "Markets", ask: "Which country has the biggest stock market?", of: "How big is the stock market of {c}?",
    lead: { kind: "leader", to: "stock-market-cap-gdp", tag: "Next to GDP", ask: "Which stock market is the biggest next to its own economy?" },
    to: ["stock-market-cap-gdp", "billionaires", "gdp-nominal", "ai-private-investment", "listed-companies"] },
  "stock-market-cap-gdp": { tag: "Markets", ask: "Which stock market is biggest next to its economy?", of: "Is the stock market of {c} big for its economy?", top: true, to: ["stock-market-cap", "fdi-inflows", "gdp-per-capita", "listed-companies"] },
  "listed-companies": { tag: "Markets", ask: "Which country has the most listed companies?", of: "How many listed companies does {c} have?", to: ["stock-market-cap", "billionaires", "gdp-nominal"] },

  // Work
  unemployment: { tag: "Jobs", ask: "Which country has the highest unemployment rate?", of: "Is unemployment also high in {c}?", top: true,
    note: "It counts people looking for work, not everyone without a job.", to: ["youth-unemployment", "labor-force-participation", "gdp-growth", "happiness", "self-employment-share"] },
  "youth-unemployment": { tag: "Jobs", ask: "Which country has the highest youth unemployment?", of: "How hard is it for young people in {c} to find work?", to: ["unemployment", "youth-share", "net-migration", "math-scores"] },
  "labor-force-participation": { tag: "Jobs", ask: "In which country does the biggest share of adults work or look for work?", of: "What share of adults in {c} work or look for work?", to: ["female-labor-participation", "unemployment", "older-population", "output-per-worker"] },
  "female-labor-participation": { tag: "Women at work", ask: "In which country does the biggest share of women work?", of: "What share of women in {c} work or look for work?", to: ["women-in-management", "labor-force-participation", "gdp-per-capita", "happiness"] },
  "women-in-management": { tag: "Women at work", ask: "Which country has the biggest share of women in management?", of: "How many managers in {c} are women?", to: ["female-labor-participation", "gdp-per-capita", "press-freedom-index"] },
  "self-employment-share": { tag: "Jobs", ask: "In which country does the biggest share of workers work for themselves?", of: "How many workers in {c} are self-employed?", to: ["gdp-per-capita", "agriculture-employment", "unemployment"] },
  "agriculture-employment": { tag: "Jobs", ask: "In which country does the biggest share of workers work in farming?", of: "How many people in {c} work in farming?", to: ["gdp-per-capita", "urban-population", "self-employment-share"] },

  // Society
  happiness: { tag: "Happiness", ask: "Which country is the happiest?", of: "Is {c} also one of the happiest countries?", top: true,
    note: "Survey answers: how people rate their own lives from 0 to 10.", to: ["gdp-per-capita", "corruption-perceptions", "press-freedom-index", "unemployment", "older-population", "big-mac", "pet-dog-ownership"] },
  "corruption-perceptions": { tag: "Trust", ask: "Which country is seen as the least corrupt?", of: "Is {c} also seen as one of the least corrupt?", top: true,
    note: "A score of how experts and business people perceive the public sector; #1 is the cleanest.", to: ["wjp-rule-of-law-index-2026", "press-freedom-index", "happiness", "gdp-per-capita", "fdi-inflows"] },
  "wjp-rule-of-law-index-2026": { tag: "Trust", ask: "Which country scores highest for the rule of law?", of: "Does {c} also score high for the rule of law?", top: true, to: ["corruption-perceptions", "press-freedom-index", "gun-homicide-rate", "gdp-per-capita"] },
  "press-freedom-index": { tag: "Freedom", ask: "Which country has the freest press?", of: "Is the press in {c} among the freest?", top: true, to: ["corruption-perceptions", "wjp-rule-of-law-index-2026", "happiness", "internet-speed-fixed"] },
  "gun-homicide-rate": { tag: "Safety", ask: "Which country has the highest gun homicide rate?", of: "How common are gun homicides in {c}?", to: ["wjp-rule-of-law-index-2026", "unemployment", "happiness"] },
  "math-scores": { tag: "School", ask: "Which country’s students score highest in math?", of: "How well do students in {c} do in math?",
    note: "PISA 2025 mean scores. China covers Beijing, Shanghai, Jiangsu and Zhejiang only, and small gaps may not be significant.", to: ["global-innovation-index", "nobel-laureates", "youth-unemployment", "gdp-per-capita"] },
  "nobel-laureates": { tag: "Science", ask: "Which country has the most Nobel laureates?", of: "How many Nobel laureates does {c} have?", to: ["global-innovation-index", "math-scores", "population", "gdp-nominal"] },
  "pet-cat-ownership": { tag: "Pets", ask: "In which country does the biggest share of people have a cat?", of: "How many people in {c} have a cat?", to: ["pet-dog-ownership", "happiness", "older-population"] },
  "pet-dog-ownership": { tag: "Pets", ask: "In which country does the biggest share of people have a dog?", of: "How many people in {c} have a dog?", to: ["pet-cat-ownership", "happiness", "urban-population"] },

  // People
  population: { tag: "People", ask: "Which country has the most people?", of: "How many people live in {c}?",
    lead: { kind: "leader", to: "population-growth", tag: "Growth", ask: "And which country’s population is growing the fastest?" },
    to: ["population-growth", "gdp-nominal", "older-population", "urban-population", "gdp-per-capita"] },
  "population-growth": { tag: "People", ask: "Which country’s population is growing the fastest?", of: "Is the population of {c} also growing fast?", top: true, to: ["youth-share", "net-migration", "gdp-growth", "population"] },
  "older-population": { tag: "Age", ask: "Which country has the oldest population?", of: "Is the population of {c} also among the oldest?", top: true,
    note: "The share of people aged 65 and over.", to: ["population-growth", "government-debt", "labor-force-participation", "net-migration", "gdp-growth"] },
  "youth-share": { tag: "Age", ask: "Which country has the youngest population?", of: "Is the population of {c} also among the youngest?", top: true,
    note: "The share of people aged 0 to 14.", to: ["population-growth", "youth-unemployment", "urban-population", "gdp-per-capita"] },
  "net-migration": { tag: "Migration", ask: "Which country gains the most people from migration?", of: "Do more people move to {c} than leave it?",
    note: "Arrivals minus departures; a negative figure means more people left.", to: ["population-growth", "refugees-hosted", "unemployment", "gdp-per-capita"] },
  "refugees-hosted": { tag: "Migration", ask: "Which country hosts the most refugees?", of: "How many refugees does {c} host?", to: ["net-migration", "population", "gdp-per-capita"] },
  "urban-population": { tag: "Cities", ask: "Which country is the most urban?", of: "How many people in {c} live in cities?", to: ["population-growth", "gdp-per-capita", "internet-speed-mobile", "agriculture-employment"] },

  // Technology
  "internet-speed-fixed": { tag: "Internet", ask: "Which country has the fastest home broadband?", of: "Is home internet also fast in {c}?", top: true, to: ["internet-speed-mobile", "generative-ai-users", "gdp-per-capita", "urban-population"] },
  "internet-speed-mobile": { tag: "Internet", ask: "Which country has the fastest mobile internet?", of: "Is mobile internet also fast in {c}?", top: true, to: ["internet-speed-fixed", "generative-ai-users", "gdp-per-capita", "urban-population"] },
  "generative-ai-users": { tag: "AI", ask: "In which country does the biggest share of adults use generative AI?", of: "How many people in {c} use generative AI?",
    note: "An estimate from Microsoft’s telemetry of its own AI products, not a survey.", to: ["ai-private-investment", "internet-speed-fixed", "output-per-worker", "ai-compute-capacity"] },
  "ai-private-investment": { tag: "AI", ask: "Which country draws the most private AI investment?", of: "How much private money goes into AI in {c}?", to: ["ai-compute-capacity", "generative-ai-users", "global-innovation-index", "stock-market-cap"] },
  "ai-compute-capacity": { tag: "AI", ask: "Which country has the most AI computing power?", of: "How much AI computing power does {c} have?", to: ["ai-private-investment", "generative-ai-users", "electricity-nuclear-share", "gdp-nominal"] },
  "global-innovation-index": { tag: "Innovation", ask: "Which country is ranked the most innovative?", of: "Is {c} also ranked among the most innovative?", top: true,
    note: "A composite score by WIPO, not a count of inventions.", to: ["nobel-laureates", "math-scores", "ai-private-investment", "gdp-per-capita", "output-per-worker"] },
  "vehicle-production": { tag: "Industry", ask: "Which country builds the most cars and trucks?", of: "How many vehicles does {c} build?", to: ["ev-market-share", "merchandise-exports", "gasoline", "gdp-nominal"] },

  // Energy
  "oil-production": { tag: "Oil", ask: "Which country produces the most oil?", of: "How much oil does {c} produce?",
    lead: { kind: "within", to: "renewable-electricity", min: 1, tag: "Oil and electricity", ask: "Which big oil producer has the greenest electricity?", group: "countries that pump at least 1 million barrels a day and have electricity data", note: "Electricity produced at home; it says nothing about the oil a country sells." },
    to: ["gasoline", "oil-reserves", "fuel-export-share", "renewable-electricity", "gdp-per-capita"] },
  "oil-reserves": { tag: "Oil", ask: "Which country has the most oil left in the ground?", of: "How much oil does {c} have in the ground?", to: ["oil-production", "gasoline", "gdp-per-capita"] },
  "renewable-electricity": { tag: "Electricity", ask: "Which country has the greenest electricity?", of: "How much of the electricity in {c} is renewable?", to: ["electricity-fossil-share", "electricity-nuclear-share", "ev-market-share", "gdp-per-capita"] },
  "electricity-fossil-share": { tag: "Electricity", ask: "Which country’s electricity leans most on fossil fuels?", of: "How much of the electricity in {c} comes from fossil fuels?", to: ["renewable-electricity", "oil-production", "electricity-nuclear-share"] },
  "electricity-nuclear-share": { tag: "Electricity", ask: "Which country relies most on nuclear power?", of: "How much of the electricity in {c} is nuclear?", to: ["renewable-electricity", "electricity-fossil-share", "gdp-per-capita"] },
  "ev-market-share": { tag: "Cars", ask: "Where are the most new cars electric?", of: "How many new cars in {c} are electric?",
    note: "Battery cars and plug-in hybrids, as a share of new car sales.", to: ["renewable-electricity", "gasoline", "gdp-per-capita", "vehicle-production"] },

  // Defence
  "military-spending": { tag: "Defence", ask: "Which country spends the biggest share of its economy on the military?", of: "How much of its economy does {c} spend on the military?", to: ["military-spending-total", "military-budget-share", "arms-imports", "government-debt", "gdp-growth"] },
  "military-spending-total": { tag: "Defence", ask: "Which country has the largest military budget?", of: "How big is the military budget of {c}?", to: ["military-spending", "arms-exports", "gdp-nominal", "government-debt"] },
  "military-budget-share": { tag: "Defence", ask: "Which government puts the most of its budget into the military?", of: "How much of its budget does the government of {c} put into the military?", to: ["military-spending", "government-debt", "arms-imports"] },
  "arms-imports": { tag: "Arms", ask: "Which country buys the most arms from abroad?", of: "How many weapons does {c} buy from abroad?",
    note: "Measured in SIPRI trend-indicator values, a volume of transfers rather than prices paid.", to: ["arms-exports", "military-spending", "military-spending-total"] },
  "arms-exports": { tag: "Arms", ask: "Which country sells the most arms abroad?", of: "How many weapons does {c} sell abroad?",
    note: "Measured in SIPRI trend-indicator values, a volume of transfers rather than prices paid.", to: ["arms-imports", "military-spending-total", "merchandise-exports"] },
};

export const TOPIC_IDS = Object.keys(TOPICS);
export const topic = (id: string): Topic | undefined => (Object.hasOwn(TOPICS, id) ? TOPICS[id] : undefined);
