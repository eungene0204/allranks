// Hand-picked pairs where the same countries are measured two ways: a total and a per-person or share figure,
// two price bases, two sides of one flow, or two related measures that readers often assume move together.
// Showing where the two orders disagree is the point; nothing is combined into a score.
// Imported by scripts/validate.mts (every pair must resolve to two published, comparable rankings),
// so keep it free of server-only imports.

export type RankPair = {
  a: string;
  b: string;
  question: string;
  /** The two tables cover different periods on purpose (a price snapshot vs an annual figure). Shown on screen. */
  mixedPeriods?: true;
};

export const RANK_PAIRS: RankPair[] = [
  // Size vs per person
  { a: "gdp-nominal", b: "gdp-per-capita", question: "Total economic size vs output per person" },
  { a: "gdp-ppp", b: "gdp-per-capita-ppp", question: "Total size vs output per person, both at purchasing-power prices" },
  { a: "gdp-nominal", b: "gdp-ppp", question: "Economic size at market exchange rates vs purchasing-power prices" },
  { a: "gdp-per-capita", b: "gdp-per-capita-ppp", question: "Output per person at market exchange rates vs purchasing-power prices" },
  { a: "population", b: "population-growth", question: "Population size vs how fast it is growing" },
  { a: "gun-homicide-count", b: "gun-homicide-rate", question: "Number of gun homicides vs gun homicides per 100,000 people" },
  { a: "oas-gun-homicides-2024", b: "oas-gun-homicide-rate-2024", question: "Number of gun homicides vs gun homicides per 100,000 people" },
  // Dollars vs share of the economy
  { a: "military-spending-total", b: "military-spending", question: "Military budget in dollars vs as a share of GDP" },
  { a: "military-spending", b: "military-budget-share", question: "Military spending as a share of GDP vs of government spending" },
  { a: "gdp-nominal", b: "military-spending-total", question: "Economic size vs military budget, both in dollars" },
  { a: "remittances", b: "remittances-gdp", question: "Remittances received in dollars vs as a share of GDP" },
  { a: "fdi-inflows", b: "foreign-investment-gdp", question: "Foreign direct investment received in dollars vs as a share of GDP" },
  { a: "fdi-outflows", b: "fdi-outflows-gdp", question: "Investment sent abroad in dollars vs as a share of GDP" },
  { a: "current-account-balance", b: "current-account-gdp", question: "Current-account balance in dollars vs as a share of GDP" },
  { a: "wdi-bx-gsr-gnfs-cd", b: "exports-gdp", question: "Exports in dollars vs as a share of GDP" },
  { a: "wdi-bm-gsr-gnfs-cd", b: "imports-gdp", question: "Imports in dollars vs as a share of GDP" },
  { a: "foreign-reserves", b: "import-reserve-cover", question: "Foreign reserves in dollars vs months of imports they would pay for" },
  // Count vs share of the population
  { a: "elderly-population-count", b: "older-population", question: "Number of people aged 65+ vs their share of the population" },
  { a: "working-age-population", b: "working-age-share", question: "Number of working-age people vs their share of the population" },
  // Two sides of one flow
  { a: "refugees-hosted", b: "refugees-origin", question: "Refugees a country hosts vs refugees who fled from it" },
  { a: "arms-exports", b: "arms-imports", question: "Arms sold abroad vs arms bought from abroad" },
  { a: "oil-production", b: "oil-reserves", question: "Oil pumped today vs proven oil left in the ground", mixedPeriods: true },
  // Related measures that are often assumed to agree
  { a: "internet-speed-fixed", b: "internet-speed-mobile", question: "Fixed broadband speed vs mobile internet speed" },
  { a: "big-mac", b: "gdp-per-capita", question: "Price of a Big Mac vs output per person", mixedPeriods: true },
  { a: "happiness", b: "gdp-per-capita", question: "Life satisfaction vs output per person" },
  { a: "urban-population", b: "urban-population-growth", question: "How urban a country is vs how fast its urban population is growing" },
  { a: "unemployment", b: "labor-force-participation", question: "Unemployment vs the share of adults in the labor force" },
  { a: "neither-working-nor-studying", b: "unemployment", question: "Young people outside work and education vs unemployment" },
  { a: "human-capital-health", b: "human-capital-education", question: "Human capital: health vs education" },
];
