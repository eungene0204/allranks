// How a theme table reads in plain words, for the home page's two-country profile (src/lib/theme-scrolly.ts themeProfile).
// A position alone does not say whether #1 is a lot of something good or of something bad, so each table states what #1
// means, what it means for one country to have more than another, and who its leaders are. Every world country table in a
// theme needs an entry (checked by scripts/insights-check.mts). All of these tables list the highest value first.
export type MeasureWording = {
  /** Unit (when neither the label nor the printed value carries it) and what #1 means: "barrels per day · #1 = most". */
  hint: string;
  /** One country has more than the other. `{c}` is the country, `{far}` becomes "far " when the gap is at least double. */
  more: string;
  /** The table's leaders, for "What about …?". */
  leaders: string;
};

export const MEASURE_WORDING: Record<string, MeasureWording> = {
  // AI infrastructure
  "ai-compute-capacity": { hint: "H100-equivalent chips · #1 = most", more: "{c} has {far}more AI computing power", leaders: "the countries with the most AI computing power" },
  "ai-cluster-power": { hint: "megawatts · #1 = most power used", more: "{c} uses {far}more power for AI supercomputers", leaders: "the countries whose AI supercomputers use the most power" },
  "ai-supercomputers": { hint: "known clusters · #1 = most", more: "{c} has {far}more AI supercomputers", leaders: "the countries with the most AI supercomputers" },
  "data-centers": { hint: "listed sites · #1 = most", more: "{c} has {far}more data centers", leaders: "the countries with the most data centers" },
  "top500-systems": { hint: "systems on the list · #1 = most", more: "{c} has {far}more TOP500 supercomputers", leaders: "the countries with the most TOP500 supercomputers" },
  "ai-private-investment": { hint: "constant 2021 prices · #1 = most", more: "{c} draws {far}more private AI investment", leaders: "the countries that draw the most private AI investment" },
  "generative-ai-users": { hint: "of working-age adults · #1 = widest use", more: "a {far}larger share of adults use generative AI in {c}", leaders: "the countries where generative AI is used most" },
  "electricity-per-capita": { hint: "kWh per person · #1 = most used", more: "{c} uses {far}more electricity per person", leaders: "the countries that use the most electricity per person" },
  // Wealth and the cost of living
  "gdp-per-capita": { hint: "US dollars · #1 = highest", more: "{c} produces {far}more per person", leaders: "the countries with the highest GDP per person" },
  "gdp-per-capita-ppp": { hint: "adjusted for local prices · #1 = highest", more: "{c} produces {far}more per person at local prices", leaders: "the countries with the highest GDP per person at local prices" },
  "household-spending-per-capita-ppp": { hint: "adjusted for local prices · #1 = most", more: "households spend {far}more per person in {c}", leaders: "the countries where households spend the most" },
  "big-mac": { hint: "US dollars · #1 = most expensive", more: "a Big Mac costs {far}more in {c}", leaders: "the countries with the most expensive Big Macs" },
  gasoline: { hint: "US dollars per liter · #1 = most expensive", more: "gasoline costs {far}more in {c}", leaders: "the countries with the most expensive gasoline" },
  inflation: { hint: "price change in a year · #1 = fastest rise", more: "inflation is {far}higher in {c}", leaders: "the countries with the highest inflation" },
  millionaires: { hint: "people · #1 = most", more: "{c} has {far}more millionaires", leaders: "the countries with the most millionaires" },
  billionaires: { hint: "people · #1 = most", more: "{c} has {far}more billionaires", leaders: "the countries with the most billionaires" },
  // Aging and work
  "older-population": { hint: "#1 = oldest", more: "people aged 65 and over make up a {far}larger share of the population in {c}", leaders: "the countries with the oldest populations" },
  "elderly-population-count": { hint: "people · #1 = most", more: "{c} has {far}more people aged 65 and over", leaders: "the countries with the most people aged 65 and over" },
  "old-age-dependency": { hint: "aged 65+ per 100 people aged 15–64 · #1 = most", more: "{c} has {far}more older people for every 100 of working age", leaders: "the countries with the most older people for every 100 of working age" },
  "youth-share": { hint: "#1 = youngest", more: "children make up a {far}larger share of the population in {c}", leaders: "the countries with the youngest populations" },
  "working-age-share": { hint: "#1 = largest share", more: "people of working age make up a {far}larger share of the population in {c}", leaders: "the countries with the largest working-age shares" },
  "labor-force-participation": { hint: "of people aged 15+ · #1 = most in the labor force", more: "a {far}larger share of people work or look for work in {c}", leaders: "the countries where the most people work or look for work" },
  "female-labor-participation": { hint: "of women aged 15+ · #1 = most in the labor force", more: "a {far}larger share of women work or look for work in {c}", leaders: "the countries where the most women work or look for work" },
  unemployment: { hint: "of the labor force · #1 = most unemployed", more: "unemployment is {far}higher in {c}", leaders: "the countries with the highest unemployment" },
  "youth-unemployment": { hint: "of the labor force aged 15–24 · #1 = most unemployed", more: "youth unemployment is {far}higher in {c}", leaders: "the countries with the highest youth unemployment" },
  // Energy transition
  "renewable-electricity": { hint: "#1 = most renewable", more: "{c} generates a {far}larger share of its electricity from renewables", leaders: "the countries with the greenest electricity" },
  "electricity-solar-share": { hint: "#1 = most solar", more: "{c} generates a {far}larger share of its electricity from solar", leaders: "the countries that lean most on solar power" },
  "electricity-wind-share": { hint: "#1 = most wind", more: "{c} generates a {far}larger share of its electricity from wind", leaders: "the countries that lean most on wind power" },
  "electricity-nuclear-share": { hint: "#1 = most nuclear", more: "{c} generates a {far}larger share of its electricity from nuclear power", leaders: "the countries that lean most on nuclear power" },
  "electricity-fossil-share": { hint: "#1 = most fossil fuel", more: "{c} generates a {far}larger share of its electricity from fossil fuels", leaders: "the countries that lean most on fossil-fuel power" },
  "electricity-coal-share": { hint: "#1 = most coal", more: "{c} generates a {far}larger share of its electricity from coal", leaders: "the countries that lean most on coal power" },
  "ev-market-share": { hint: "of new car sales · #1 = most electric", more: "electric cars make up a {far}larger share of new car sales in {c}", leaders: "the countries where the most new cars are electric" },
  "oil-production": { hint: "barrels per day · #1 = most oil", more: "{c} produces {far}more oil", leaders: "the world’s biggest oil producers" },
  "oil-reserves": { hint: "barrels · #1 = most oil", more: "{c} has {far}more oil in the ground", leaders: "the countries with the most oil in the ground" },
  // Trade and globalization
  "merchandise-exports": { hint: "goods sold abroad · #1 = most", more: "{c} exports {far}more goods", leaders: "the world’s biggest goods exporters" },
  "merchandise-imports": { hint: "goods bought abroad · #1 = most", more: "{c} imports {far}more goods", leaders: "the world’s biggest goods importers" },
  "service-exports-bop": { hint: "services sold abroad · #1 = most", more: "{c} exports {far}more services", leaders: "the world’s biggest service exporters" },
  "trade-openness": { hint: "exports plus imports, of GDP · #1 = most trade", more: "trade is {far}larger relative to GDP in {c}", leaders: "the countries that trade the most relative to GDP" },
  "external-balance-gdp": { hint: "exports minus imports, of GDP · #1 = largest surplus", more: "{c} has the higher trade balance relative to GDP", leaders: "the countries with the largest trade surpluses relative to GDP" },
  "fdi-inflows": { hint: "net, in a year · #1 = most", more: "{c} draws {far}more foreign investment", leaders: "the countries that draw the most foreign investment" },
  "fdi-outflows": { hint: "net, in a year · #1 = most", more: "{c} invests {far}more abroad", leaders: "the countries that invest the most abroad" },
  remittances: { hint: "received in a year · #1 = most", more: "{c} receives {far}more remittances", leaders: "the countries that receive the most remittances" },
  "remittances-gdp": { hint: "#1 = most reliant", more: "remittances are {far}larger relative to GDP in {c}", leaders: "the countries that rely most on remittances" },
  // Innovation and the digital economy
  "global-innovation-index": { hint: "score out of 100 · #1 = highest", more: "{c} scores {far}higher on the Global Innovation Index", leaders: "the countries that score highest for innovation" },
  "innovation-human-capital-research": { hint: "score out of 100 · #1 = highest", more: "{c} scores {far}higher on human capital and research", leaders: "the countries that score highest on human capital and research" },
  "innovation-knowledge-technology": { hint: "score out of 100 · #1 = highest", more: "{c} scores {far}higher on knowledge and technology outputs", leaders: "the countries that score highest on knowledge and technology outputs" },
  "internet-speed-fixed": { hint: "#1 = fastest", more: "home broadband is {far}faster in {c}", leaders: "the countries with the fastest home broadband" },
  "internet-speed-mobile": { hint: "#1 = fastest", more: "mobile internet is {far}faster in {c}", leaders: "the countries with the fastest mobile internet" },
  "ict-services-exports": { hint: "sold abroad in a year · #1 = most", more: "{c} exports {far}more IT and software services", leaders: "the world’s biggest IT and software services exporters" },
  "ict-service-export-share": { hint: "#1 = largest share", more: "digital services make up a {far}larger share of service exports in {c}", leaders: "the countries whose service exports are the most digital" },
  "math-scores": { hint: "PISA points · #1 = highest", more: "students score {far}higher in math in {c}", leaders: "the countries whose students score highest in math" },
};
