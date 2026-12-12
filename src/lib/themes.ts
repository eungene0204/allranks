// Theme bundles: several published rankings read together around one subject. The intro text says what the
// rankings measure and how they connect, never why a country ranks where it does. Imported by scripts/validate.mts,
// so keep it free of server-only imports.

export type Theme = {
  id: string;
  title: string;
  /** The question the theme report answers (data reports: key question → findings → chapters → sources and limits). */
  question: string;
  /** The front page's short question (6–14 words, one idea): the featured story asks it over two countries' positions in the
   *  theme's own tables, so the question and the chart are about the same thing. It must not imply a cause. */
  hook?: string;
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
    hook: "Does leading on AI chips mean leading on every part of AI?",
    question: "Where is the computing power behind AI, and what does it take to run it?",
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
    hook: "Does living in a richer country mean paying more for everything?",
    question: "How far apart are what countries produce per person, what people spend and what things cost?",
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
    hook: "Do the oldest countries also have the fewest people at work?",
    question: "How old are populations, and how many people of working age are there to support them?",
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
  {
    id: "energy-transition",
    hook: "Do the countries that pump the most oil also run on clean power?",
    question: "How much of each country’s electricity is already clean, and how much still comes from fossil fuels?",
    title: "The energy transition: power, cars and oil",
    dek: "How each country makes its electricity, how fast electric cars are selling, and who still pumps the most oil.",
    icon: "⚡",
    intro: [
      "These rankings follow the shift in energy from several sides. The electricity rankings show what share of each country’s power generation comes from renewables, solar, wind, nuclear, coal and fossil fuels as a whole. Each is a share of generation, so a small grid and a large one can sit side by side.",
      "Electric cars’ share of new car sales shows one part of transport, not the cars already on the road. Oil production and proven reserves are measured in barrels, not as shares, and describe supply rather than how much oil a country uses. Shares of electricity generation do not cover heating, industry or transport fuels.",
    ],
    rankingIds: ["renewable-electricity", "electricity-solar-share", "electricity-wind-share", "electricity-nuclear-share", "electricity-fossil-share", "electricity-coal-share", "ev-market-share", "oil-production", "oil-reserves"],
    guideIds: [],
  },
  {
    id: "trade-and-globalization",
    hook: "Do the biggest traders also depend most on trade?",
    question: "Which economies depend most on trade and on money from abroad?",
    title: "Trade and globalization: goods, services, money",
    dek: "Who sells the most to the world, which economies depend most on trade, and how money crosses borders.",
    icon: "🚢",
    intro: [
      "The first rankings measure trade in dollars: exports and imports of goods, and exports of services such as transport, travel and software. Trade openness then divides exports plus imports by GDP, which can put small economies ahead of large ones, and the external balance shows exports minus imports as a share of GDP.",
      "Money also crosses borders as investment and as remittances. Foreign direct investment is a net flow in a single year and can be negative when investors withdraw more than they put in. Remittances are money workers send home; the share-of-GDP ranking shows where they matter most to the economy, which is a different list from where the largest sums arrive.",
    ],
    rankingIds: ["merchandise-exports", "merchandise-imports", "service-exports-bop", "trade-openness", "external-balance-gdp", "fdi-inflows", "fdi-outflows", "remittances", "remittances-gdp"],
    guideIds: [],
  },
  {
    id: "innovation-and-digital",
    hook: "Do the most connected countries also turn out the most research?",
    question: "Which countries turn research and connectivity into innovation output?",
    title: "Innovation and the digital economy",
    dek: "Innovation scores, internet speeds, software exports, AI use and math skills — the ingredients of a digital economy.",
    icon: "💡",
    intro: [
      "WIPO’s Global Innovation Index scores countries on many inputs and outputs; two of its pillars, human capital and research, and knowledge and technology outputs, are listed separately here. These are composite scores built from many indicators, so the overall position can hide strengths and weaknesses within it.",
      "The other rankings are single measurements: median internet download speeds from Ookla speed tests, exports of computer and telecommunications services in dollars and as a share of service exports, the estimated share of adults using generative AI, and PISA 2025 mathematics scores for 15-year-olds. Speed tests reflect people who run them, and PISA covers participating education systems only.",
    ],
    rankingIds: ["global-innovation-index", "innovation-human-capital-research", "innovation-knowledge-technology", "internet-speed-fixed", "internet-speed-mobile", "ict-services-exports", "ict-service-export-share", "generative-ai-users", "math-scores"],
    guideIds: ["internet-use-and-coverage"],
  },
];

export const getTheme = (id: string) => THEMES.find((theme) => theme.id === id);
export const themesForRanking = (rankingId: string) => THEMES.filter((theme) => theme.rankingIds.includes(rankingId));
