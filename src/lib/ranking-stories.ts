// The hand-written half of the ranking pages' scroll stories (FR-180): for a well-known ranking, which list its #1 also leads,
// where the surprise is, and a second country that breaks the pattern. Editors choose the links and write the questions and the
// reasons; every country, rank and value is read from the data (src/lib/scroll-story.ts), and a turn that stops holding is
// dropped. Reasons say what two measures count, never why a country ranks where it does.
// Not here on purpose: rankings led by Ukraine (net migration, military share of the budget) — a war is not a plot twist.

/** A list read in a sentence: "#3 of 186 for GDP per person". */
export const NOUNS: Record<string, string> = {
  "eu-egovernment-use-2026": "use of public authority websites and apps in 2026",
  "eu-internet-banking-2026": "online banking use in 2026",
  "eu-housing-cost-overburden-2025": "holding down housing cost overburden in 2025",
  "eu-renewable-electricity-generation-share-2026-q3": "renewables’ share of electricity generation in Q3 2026",
  "eu-renewable-energy-share-2025": "renewables’ share of final energy in 2025",
  "eu-motor-fuel-inflation-2026-11": "annual motor fuel inflation", "eu-hicp-inflation-2026-11": "annual consumer price inflation",
  "agriculture-employment": "the share of workers in farming", "ai-compute-capacity": "AI computing power", "ai-private-investment": "private AI investment",
  "arms-exports": "arms exports", "arms-imports": "arms imports", "billionaires": "the number of billionaires", "corruption-perceptions": "low perceived corruption",
  "domestic-savings-gdp": "savings as a share of GDP", "electricity-fossil-share": "fossil-fuel electricity", "electricity-nuclear-share": "nuclear electricity",
  "ev-market-share": "electric cars’ share of new car sales", "exports-gdp": "exports as a share of GDP", "fdi-inflows": "foreign investment",
  "female-labor-participation": "the share of women in the labor force", "fuel-export-share": "fuel’s share of exports", "gasoline": "gasoline price",
  "gdp-growth": "GDP growth", "gdp-nominal": "total GDP", "gdp-per-capita": "GDP per person", "gdp-per-capita-ppp": "GDP per person at local prices",
  "gdp-ppp": "total GDP at local prices", "generative-ai-users": "generative AI use", "global-innovation-index": "the innovation score",
  "government-debt": "government debt", "happiness": "happiness", "household-spending-per-capita-ppp": "household spending per person", "inflation": "inflation",
  "innovation-knowledge-technology": "knowledge and technology output", "internet-speed-fixed": "home internet speed", "internet-speed-mobile": "mobile internet speed",
  "investment-gdp": "investment as a share of GDP", "labor-force-participation": "the share of people in the labor force", "listed-companies": "the number of listed companies",
  "math-scores": "math scores", "merchandise-exports": "goods exports", "military-budget-share": "the military’s share of the government budget",
  "military-spending": "military spending as a share of GDP", "military-spending-total": "total military spending", "millionaires": "the number of millionaires",
  "net-migration": "net migration", "nobel-laureates": "Nobel laureates", "oil-production": "oil production", "oil-reserves": "oil reserves",
  "output-per-worker": "output per worker", "population": "population", "population-growth": "population growth", "press-freedom-index": "press freedom",
  "renewable-electricity": "renewable electricity", "self-employment-share": "the share of workers who are self-employed", "stock-market-cap": "stock market size",
  "stock-market-cap-gdp": "stock market size relative to GDP", "unemployment": "unemployment", "vehicle-production": "vehicle production",
  "wdi-pa-nus-gdp-pli": "the overall price level", "wjp-rule-of-law-index-2026": "the rule of law", "women-in-management": "women’s share of managers",
  "youth-share": "the share of children", "youth-unemployment": "youth unemployment",
};

/**
 * One turn of a story. `to` is the list it opens, `ask` the question that leads there, `why` one plain sentence.
 * `up`: the surprise is a high place; otherwise a place well short of the top (past #20), worded by how far down it is.
 */
type Turn = { to: string; ask: string; why: string; up?: true };
export type StorySpec = {
  /** A list the #1 is also near the top of. */
  also?: Omit<Turn, "why" | "up">;
  twist?: Turn;
  /** A second country from this list's first ten, and where it breaks the pattern. */
  other?: Turn & { country: string };
};

const GDP_IN = "How rich is it per person?";

export const RANKING_STORIES: Record<string, StorySpec> = {
  "eu-egovernment-use-2026": {
    also: { to: "eu-internet-banking-2026", ask: "Does Denmark lead in online banking too?" },
    twist: { to: "eu-housing-cost-overburden-2025", ask: "Does leading online also mean lighter housing costs?", why: "One measure counts use of public authority websites and apps; the other counts people in households spending over 40% of disposable income on housing." },
  },
  "eu-renewable-electricity-generation-share-2026-q3": {
    also: { to: "eu-renewable-energy-share-2025", ask: "Where does Latvia place when heating and transport also count?" },
    other: {
      country: "SE",
      to: "eu-renewable-energy-share-2025",
      up: true,
      ask: "Which country leads on the broader measure?",
      why: "The annual measure includes heating and transport. Its accounting and time period differ from the quarterly share of net electricity generation.",
    },
  },
  "eu-motor-fuel-inflation-2026-11": {
    also: { to: "eu-hicp-inflation-2026-11", ask: "How fast are consumer prices rising overall?" },
    other: { country: "DK", to: "eu-hicp-inflation-2026-11", ask: "Does Denmark follow the same pattern?", why: "Motor fuels and lubricants are one part of the household consumption basket; the overall rate includes other goods and services." } },
  // Work
  "agriculture-employment": {
    also: { to: "self-employment-share", ask: "Do those farmers work for themselves?" },
    twist: { to: "gdp-per-capita", ask: GDP_IN, why: "One list counts where people work; the other counts the value of everything the country produces, per person." },
    other: { country: "NE", to: "unemployment", ask: "Does a farming country have few jobs?", why: "Working a family plot counts as having a job, so a low unemployment rate can sit beside a low income." } },
  "self-employment-share": {
    also: { to: "agriculture-employment", ask: "What kind of work is it?" },
    twist: { to: "gdp-per-capita", ask: "A nation of entrepreneurs must be rich, then?", why: "The figure counts everyone who works for themselves, from a farm plot or a market stall to a firm." },
    other: { country: "NE", to: "unemployment", ask: "And how many are out of work?", why: "People who work for themselves count as employed, however little the work pays." } },
  "female-labor-participation": {
    also: { to: "self-employment-share", ask: "Are those office jobs?" },
    twist: { to: "gdp-per-capita", ask: "More people at work, so a richer country?", why: "This list counts how many women work or look for work, not what the work pays." },
    other: { country: "BI", to: "output-per-worker", ask: "How much does each worker produce?", why: "A high share of people at work and a high output from each of them are two different things." } },
  "labor-force-participation": {
    also: { to: "gdp-per-capita-ppp", ask: "Does all that work go with a high income?" },
    twist: { to: "self-employment-share", ask: "How many of them are their own boss?", why: "Nearly everyone there who works is on someone else’s payroll." },
    other: { country: "MG", to: "gdp-per-capita", ask: "So more people at work means a richer country?", why: "Two countries can have almost the same share of people at work and very different incomes." } },
  "youth-unemployment": {
    also: { to: "unemployment", ask: "Is it only the young?" },
    twist: { to: "labor-force-participation", ask: "How many people are looking for work at all?", why: "The unemployment rate counts only people in the labor force, so those who are not looking for work do not appear in it." },
    other: { country: "ZA", to: "stock-market-cap-gdp", up: true, ask: "Does a country like that have weak markets too?", why: "A large stock market and scarce jobs can exist in the same economy." } },
  "women-in-management": {
    twist: { to: "female-labor-participation", ask: "So most women there work?", why: "One list is the share of managers who are women; the other is the share of women who work or look for work." },
    other: { country: "CR", to: "female-labor-participation", ask: "Is that unusual?", why: "Many women among the managers does not mean many women at work." } },

  // Income, prices, growth
  "gdp-growth": {
    also: { to: "fuel-export-share", ask: "What does it sell to the world?" },
    twist: { to: "labor-force-participation", ask: "A boom must mean everyone is working?", why: "GDP counts the value of output, oil included; this list counts people who work or look for work." },
    other: { country: "ET", to: "gdp-per-capita", ask: "So the fastest growers are the richest?", why: "Growth is how fast an economy expands, not how large it already is per person." } },
  "gdp-per-capita-ppp": {
    also: { to: "output-per-worker", ask: "Do its workers produce as much?" },
    twist: { to: "happiness", ask: "Are people there the happiest, too?", why: "Happiness comes from a survey that asks people to rate their own lives from 0 to 10; it does not measure income." },
    other: { country: "LU", to: "gdp-growth", ask: "Do rich countries keep growing the fastest?", why: "A high level of output and a fast rise in it are separate measures." } },
  "gdp-ppp": {
    also: { to: "merchandise-exports", ask: "Does it sell the most to the world, too?" },
    twist: { to: "gdp-per-capita", ask: GDP_IN, why: "A total adds everyone up; dividing it by the population gives a very different list." },
    other: { country: "IN", to: "gdp-per-capita", ask: "Is that true of other giants?", why: "A very large total is shared by a very large population." } },
  "output-per-worker": {
    also: { to: "gdp-per-capita", ask: "Does that make it the richest?" },
    twist: { to: "gdp-growth", ask: "Then it must be growing fast?", why: "A high level of output and a fast rise in it are separate measures." },
    other: { country: "GY", to: "labor-force-participation", ask: "Do productive countries have more people at work?", why: "Output per worker divides by the people at work, so it can be high where few people work." } },
  "household-spending-per-capita-ppp": {
    also: { to: "gdp-per-capita", ask: "Is it the richest, too?" },
    twist: { to: "gasoline", ask: "So everything there is expensive?", why: "Total spending adds up everything a household buys; this is the price of one product." },
    other: { country: "DE", to: "gdp-growth", ask: "Do big spenders live in fast-growing economies?", why: "Spending a lot per person says how high consumption is, not how fast the economy is moving." } },
  "domestic-savings-gdp": {
    also: { to: "gdp-per-capita", ask: "Is it rich, then?" },
    twist: { to: "investment-gdp", ask: "Does it invest all those savings at home?", why: "Savings are the part of GDP not consumed; investment is what is spent on buildings and equipment at home." },
    other: { country: "GA", to: "gdp-per-capita", ask: "So only rich countries save this much?", why: "A country can save a large share of its GDP without a high GDP per person." } },
  "investment-gdp": {
    also: { to: "domestic-savings-gdp", ask: "Does it save as much as it invests?" },
    twist: { to: "gdp-per-capita", ask: GDP_IN, why: "Investment here is a share of GDP, so a small economy can put a large share of it into roads and buildings." },
    other: { country: "DZ", to: "fdi-inflows", ask: "Does the money come from abroad?", why: "Investment at home and money coming in from foreign investors are counted separately." } },
  inflation: {
    also: { to: "government-debt", ask: "How is its government doing?" },
    twist: { to: "gasoline", ask: "Then everything there must be expensive?", why: "Inflation is how fast prices rise at home; this is the price of one product, in US dollars." },
    other: { country: "ZW", to: "gdp-growth", up: true, ask: "So high inflation means a shrinking economy?", why: "Prices and output are measured separately, and both can rise quickly in the same year." } },
  "government-debt": {
    also: { to: "inflation", ask: "Are prices under control?" },
    twist: { to: "fdi-inflows", ask: "Do foreign investors still come?", why: "Debt is what a government owes; this list is the money foreign companies invest in a year." },
    other: { country: "SG", to: "inflation", ask: "So heavy debt goes with runaway prices?", why: "Two governments can owe a lot next to their GDP while prices move at very different speeds." } },
  "wdi-pa-nus-gdp-pli": {
    also: { to: "happiness", ask: "Are people unhappy about it?" },
    twist: { to: "inflation", ask: "Then prices must be rising the fastest there, too?", why: "One list shows how high prices are; the other shows how fast they are changing." },
    other: { country: "CH", to: "inflation", ask: "Is it the same in the next most expensive country?", why: "Prices there are among the highest in the world, and among the slowest to rise." } },

  // Wealth and markets
  billionaires: {
    also: { to: "stock-market-cap", ask: "Does it have the biggest stock market, too?" },
    twist: { to: "happiness", ask: "Does all that money make it the happiest?", why: "Happiness comes from a survey of ordinary residents; a count of billionaires describes the very top." },
    other: { country: "IN", to: "gdp-per-capita", ask: "So countries with many billionaires are rich?", why: "A count can be high in a country with many people even when the average income is low." } },
  millionaires: {
    also: { to: "billionaires", ask: "And the most billionaires?" },
    twist: { to: "happiness", ask: "Is it the happiest country as well?", why: "One list counts wealthy people; the other asks a sample of everyone to rate their own lives." },
    other: { country: "CN", to: "gdp-per-capita", ask: "Are the countries with many millionaires the richest per person?", why: "A large population can hold many millionaires and still have a middling average." } },
  "listed-companies": {
    also: { to: "gdp-nominal", ask: "Is its economy as big?" },
    twist: { to: "gdp-per-capita", ask: GDP_IN, why: "The number of companies on the stock exchange says little about output per person." },
    other: { country: "IN", to: "gdp-per-capita", ask: "And the country in second place?", why: "It pairs a long list of companies with a low figure per person." } },
  "stock-market-cap-gdp": {
    also: { to: "fdi-inflows", ask: "Does foreign money flow in, too?" },
    twist: { to: "gdp-nominal", ask: "So it must be a huge economy?", why: "This list divides the stock market by GDP, so a small economy with a large exchange comes out on top." },
    other: { country: "ZA", to: "unemployment", up: true, ask: "Does a big stock market go with plenty of jobs?", why: "The value of listed companies and the share of people looking for work are separate measures." } },

  // Trade and industry
  "merchandise-exports": {
    also: { to: "gdp-nominal", ask: "Is its economy as big?" },
    twist: { to: "exports-gdp", ask: "Then it must live on exports?", why: "Dollars show how much a country sells; the share shows how much exports weigh next to its whole economy." } },
  "exports-gdp": {
    also: { to: "fdi-inflows", ask: "Does foreign money flow in, too?" },
    twist: { to: "gdp-nominal", ask: "So it must be one of the largest economies?", why: "The share can pass 100% where goods arrive from abroad and are sold on, since GDP counts only the value added at home." },
    other: { country: "LU", to: "merchandise-exports", ask: "Does second place sell a lot of goods?", why: "Exports here include services such as finance, which a list of goods leaves out." } },
  "fuel-export-share": {
    also: { to: "oil-reserves", ask: "Does it still have plenty in the ground?" },
    twist: { to: "gasoline", ask: "What does it charge its own drivers?", why: "One list is what a country sells abroad; the other is what drivers pay at the pump at home." },
    other: { country: "NG", to: "gdp-per-capita", ask: "Do fuel exporters get rich?", why: "The share shows how much of the exports is fuel, not how much money there is for each person." } },
  "vehicle-production": {
    also: { to: "merchandise-exports", ask: "Does it export the most, too?" },
    twist: { to: "gdp-per-capita", ask: GDP_IN, why: "A count of vehicles is a total; output per person divides by a very large population." },
    other: { country: "KR", to: "ev-market-share", ask: "Do the big carmakers buy the most electric cars?", why: "One list counts vehicles built in the country; the other looks at what its own buyers choose." } },

  // Energy
  "oil-production": {
    also: { to: "oil-reserves", ask: "Does it have the most left in the ground?" },
    twist: { to: "fuel-export-share", ask: "So it lives on selling fuel?", why: "A large economy sells many other things, so fuel can be a modest part of its exports." },
    other: { country: "SA", to: "gasoline", ask: "And what do drivers in oil countries pay?", why: "The amount a country pumps and the price at its own pumps are separate things." } },
  "oil-reserves": {
    twist: { to: "oil-production", ask: "So it pumps the most?", why: "Reserves are what is in the ground; production is what comes out of it each day." },
    other: { country: "IR", to: "gdp-growth", ask: "Does oil in the ground mean a growing economy?", why: "Reserves are a stock; growth is what changed in one year." } },
  "electricity-fossil-share": {
    twist: { to: "oil-production", ask: "Then it must be an oil giant?", why: "What a country burns for electricity can be imported, or be gas or coal rather than oil." },
    other: { country: "SG", to: "gdp-per-capita-ppp", up: true, ask: "Is this only a matter of income?", why: "Countries with very different incomes sit side by side near the top of this list." } },
  "electricity-nuclear-share": {
    twist: { to: "renewable-electricity", ask: "Is it a leader on renewables, too?", why: "Nuclear power is not counted as renewable, although neither burns fossil fuel." },
    other: { country: "SK", to: "renewable-electricity", ask: "Is second place any different?", why: "Where nuclear makes most of the electricity, less of it is left for other sources." } },
  "ev-market-share": {
    also: { to: "gasoline", ask: "What does gasoline cost there?" },
    twist: { to: "oil-production", up: true, ask: "So it has no oil of its own?", why: "What a country sells abroad and what its own drivers buy can be very different." },
    other: { country: "NP", to: "gdp-per-capita", ask: "Are electric cars only for rich countries?", why: "The figure is a share of new car sales, and it can be high even where few cars are sold." } },

  // Technology and science
  "ai-compute-capacity": {
    also: { to: "ai-private-investment", ask: "Does the money go there, too?" },
    twist: { to: "generative-ai-users", ask: "Then people there must use AI the most?", why: "One list counts the machines in a country; the other estimates how many adults use the tools." },
    other: { country: "JP", to: "renewable-electricity", ask: "What kind of electricity is behind the machines?", why: "The share describes the whole power grid, not the part AI uses." } },
  "ai-private-investment": {
    also: { to: "ai-compute-capacity", ask: "Does it have the computers, too?" },
    twist: { to: "generative-ai-users", ask: "Then people there must use AI the most?", why: "Money put into AI companies and people using their tools are counted separately." },
    other: { country: "CN", to: "generative-ai-users", ask: "Is it the same in the country it competes with?", why: "Its place for investment is far above its place for everyday use." } },
  "generative-ai-users": {
    also: { to: "internet-speed-mobile", ask: "Is its internet fast, too?" },
    twist: { to: "math-scores", ask: "So its students must be strong in math?", why: "One list estimates how many adults use AI tools; the other tests 15-year-olds in class." },
    other: { country: "NO", to: "math-scores", ask: "Is it an exception?", why: "It sits near the top for AI use and near the bottom of the countries tested in math." } },
  "global-innovation-index": {
    also: { to: "gdp-per-capita", ask: "Is it rich, too?" },
    twist: { to: "gdp-growth", ask: "So its economy must be racing ahead?", why: "The index scores research, technology and institutions; growth is what changed in one year." },
    other: { country: "KR", to: "happiness", ask: "Are innovative countries the happiest?", why: "The index scores research and technology; happiness comes from a survey that asks people to rate their own lives." } },
  "internet-speed-fixed": {
    also: { to: "generative-ai-users", ask: "Do people there use AI more, too?" },
    twist: { to: "population", ask: "Is it a big country?", why: "The speed is a median, so a small country can top a list that big ones would win on totals." },
    other: { country: "FR", to: "internet-speed-mobile", ask: "Is fast home internet a sign of fast phones?", why: "Home lines and mobile networks are separate systems, tested separately." } },
  "math-scores": {
    also: { to: "innovation-knowledge-technology", ask: "Does that show up in technology?" },
    twist: { to: "gdp-per-capita", ask: "Do the top students live in the richest country?", why: "The income figure covers the whole country; in China, the test covers only Beijing, Shanghai, Jiangsu and Zhejiang." },
    other: { country: "HK", to: "happiness", ask: "Are people happiest where scores are highest?", why: "The test measures math at age 15; the happiness survey asks people to rate their own lives." } },
  "nobel-laureates": {
    also: { to: "global-innovation-index", ask: "Is it still innovative today?" },
    twist: { to: "math-scores", ask: "So its students must be top in math?", why: "Laureates are counted over more than a century; the test covers today’s 15-year-olds." },
    other: { country: "FR", to: "math-scores", ask: "Is it the only one?", why: "A long list of laureates from the past and test scores today are separate things." } },

  // Society and people
  happiness: {
    also: { to: "corruption-perceptions", ask: "Do people there see their government as clean?" },
    twist: { to: "gdp-growth", ask: "Is its economy booming?", why: "People rate their own lives as they are; growth is how much the economy changed in a year." },
    other: { country: "CR", to: "gdp-per-capita", ask: "So you have to be rich to be happy?", why: "Some countries rate their lives among the highest with a far smaller GDP per person." } },
  "press-freedom-index": {
    also: { to: "corruption-perceptions", ask: "Is its government clean, too?" },
    twist: { to: "gdp-growth", ask: "Do free countries also grow the fastest?", why: "The score rates how freely journalists can work; growth is how much the economy changed in a year." },
    other: { country: "EE", to: "internet-speed-fixed", ask: "A free press needs fast internet, surely?", why: "Freedom to report and the speed of home lines are measured separately." } },
  "wjp-rule-of-law-index-2026": {
    also: { to: "corruption-perceptions", ask: "Is it the least corrupt, too?" },
    twist: { to: "gdp-growth", ask: "Do fair courts come with fast growth?", why: "The score rates how laws work in practice; growth is how much the economy changed in a year." },
    other: { country: "DE", to: "gdp-growth", ask: "Is that true of others near the top?", why: "It pairs a high score for the rule of law with slow growth that year." } },
  "population-growth": {
    also: { to: "net-migration", ask: "Where do the new people come from?" },
    twist: { to: "youth-share", ask: "So it must be full of children?", why: "A population can grow through people who move in as well as through births." },
    other: { country: "TD", to: "gdp-per-capita", ask: "Do only rich countries grow this fast?", why: "A population can also grow quickly in a country with a low income, where births outnumber deaths." } },
  "youth-share": {
    also: { to: "population-growth", ask: "Is its population growing fast?" },
    twist: { to: "gdp-per-capita", ask: GDP_IN, why: "Output is divided by everyone, children included, so a young population spreads it over more people who are not yet at work." },
    other: { country: "SO", to: "labor-force-participation", ask: "Does a young country have many people at work?", why: "Children under 15 are not counted in this share at all; it looks only at people old enough to work." } },

  // Defence
  "military-spending-total": {
    also: { to: "arms-exports", ask: "Does it sell the most weapons, too?" },
    twist: { to: "military-spending", ask: "So the military takes the biggest share of its economy?", why: "The largest budget in dollars can be a moderate share of the largest economy." },
    other: { country: "DE", to: "military-budget-share", ask: "How much of a government’s budget does it take?", why: "A large sum can still be a small part of what a government spends." } },
  "arms-exports": {
    also: { to: "military-spending-total", ask: "Does it spend the most on its own military?" },
    twist: { to: "military-spending", ask: "And as a share of its economy?", why: "The largest budget in dollars can be a moderate share of the largest economy." },
    other: { country: "KR", to: "arms-imports", ask: "Do the big sellers also buy the most?", why: "Selling weapons and buying them from abroad are counted separately." } },
  "arms-imports": {
    also: { to: "military-spending", ask: "How much of its economy goes to the military?" },
    other: { country: "JP", to: "military-spending", ask: "So the big buyers all spend heavily?", why: "A country can buy many weapons abroad while the military takes a small share of its GDP." } },
};
