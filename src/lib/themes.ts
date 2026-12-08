// Theme bundles: several published rankings read together around one subject. The intro text says what the
// rankings measure and how they connect, never why a country ranks where it does. Imported by scripts/validate.mts,
// so keep it free of server-only imports.

export type Theme = {
  id: string;
  title: string;
  /** One-line hook for cards. */
  dek: string;
  icon: string;
  /** What the bundle covers and how the measures fit together. */
  intro: string[];
  /** Ordered: each later ranking adds a different angle on the same subject. */
  rankingIds: string[];
  /** Reading guides (src/lib/reading-guides.ts) that explain a measure in the bundle. */
  guideIds: string[];
};

export const THEMES: Theme[] = [
  {
    id: "ai-infrastructure",
    title: "AI infrastructure: chips, power and data centers",
    dek: "Who has the computing power behind AI, how much electricity it draws, and where the money goes.",
    icon: "🖥️",
    intro: [
      "Training and running large AI models needs specialised computers, the electricity to run them and buildings to house them. These rankings look at each layer separately: the number of known AI supercomputers, their combined computing power and power draw, the data centers listed in each country, and private investment in AI companies.",
      "The rankings come from different sources and dates. Counts of supercomputers and data centers depend on what each source can observe, so a country with fewer listed facilities is not necessarily one with less capacity. Electricity use per person and the renewable share of generation describe each country’s whole grid, not the part used by AI.",
    ],
    rankingIds: ["ai-compute-capacity", "ai-cluster-power", "ai-supercomputers", "data-centers", "top500-systems", "ai-private-investment", "generative-ai-users", "electricity-per-capita", "renewable-electricity"],
    guideIds: [],
  },
  {
    id: "wealth-and-cost-of-living",
    title: "Wealth and the cost of living",
    dek: "Output per person, what households spend, and what everyday things cost — side by side.",
    icon: "💵",
    intro: [
      "A country’s average income and what life there costs are different questions. GDP per person at market exchange rates and at purchasing-power prices can order countries quite differently, because the second adjusts for local prices. Household spending per person looks at consumption rather than output.",
      "Prices of single goods, such as a Big Mac or a liter of gasoline, show one item each and are shaped by taxes, subsidies and local costs. Inflation measures how fast prices changed during the year, not how high they are. Counts of millionaires and billionaires describe the top of the wealth distribution, not the typical resident.",
    ],
    rankingIds: ["gdp-per-capita", "gdp-per-capita-ppp", "household-spending-per-capita-ppp", "big-mac", "gasoline", "inflation", "millionaires", "billionaires"],
    guideIds: ["economic-size-and-living-standards", "inflation-and-price-levels"],
  },
  {
    id: "aging-and-work",
    title: "Aging populations and the labor market",
    dek: "Where populations are oldest and youngest, and how many people are working or looking for work.",
    icon: "👵",
    intro: [
      "The age structure of a population shapes how many people are of working age. These rankings show the share of people aged 65 and over and under 15, the working-age share, and the old-age dependency ratio, which compares the number of people aged 65 and over with those aged 15 to 64.",
      "Labor-market rankings then show how many people aged 15 and over are working or looking for work, for women separately, and unemployment overall and for people aged 15 to 24. The dependency ratio counts people by age only; it does not measure who actually works or receives support.",
    ],
    rankingIds: ["older-population", "elderly-population-count", "old-age-dependency", "youth-share", "working-age-share", "labor-force-participation", "female-labor-participation", "unemployment", "youth-unemployment"],
    guideIds: ["unemployment-and-job-markets"],
  },
];

export const getTheme = (id: string) => THEMES.find((theme) => theme.id === id);
export const themesForRanking = (rankingId: string) => THEMES.filter((theme) => theme.rankingIds.includes(rankingId));
