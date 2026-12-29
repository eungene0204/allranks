import "server-only";
import { allRankings, countryCodes, countryInfo, rankingsIn } from "./data";
import { CATEGORIES, getCategory } from "./categories";
import type { Ranking } from "./types";
import { isIndexable } from "./index-policy";

type TopicRule = { id: string; name: string; description: string; match: RegExp };
const rules: Record<string, TopicRule[]> = {
  economy: [
    { id: "business-regulation", name: "Business regulation and economic rights", description: "Compare business regulations, public services and legal frameworks affecting economic participation.", match: /^(?:WBL:|B-READY)|women.*(?:law|economic)|business regulation/i },
    { id: "employment", name: "Employment and wages", description: "Compare employment, unemployment, labour participation and pay across economies.", match: /employment|unemploy|labou?r|wage|paid employees|occupation|workforce/i },
    { id: "government-finance", name: "Government finance", description: "Compare public revenue, taxes, expenditure, debt and fiscal balances.", match: /government|tax|public debt|fiscal|public sector/i },
    { id: "trade", name: "International trade and investment", description: "Compare imports, exports, foreign investment, remittances and external balances.", match: /trade|export|import|foreign direct|remittance|balance of payments|external balance|current account/i },
    { id: "banking", name: "Banking and finance", description: "Compare credit, deposits, access to finance, interest rates and financial institutions.", match: /bank|credit|deposit|loan|interest rate|finance|financial|insurance|reserve|money supply/i },
    { id: "income-wealth", name: "Income and wealth", description: "Compare earnings, household income, wealth and the distribution of economic resources.", match: /income|wealth|millionaire|billionaire|poverty|inequality|consumption/i },
    { id: "prices", name: "Inflation and prices", description: "Compare consumer prices, inflation and price-level measures, using each list's stated units.", match: /inflation|price|deflator|cost of living/i },
    { id: "gdp-growth", name: "GDP and economic growth", description: "Compare economic output, growth, productivity and the composition of national economies.", match: /gdp|gross domestic|gross value|economic growth|output|productivity|national expenditure/i },
  ],
  tech: [
    { id: "connectivity", name: "Internet and connectivity", description: "Compare internet access, broadband and mobile network performance.", match: /internet|broadband|mobile internet|website|communications/i },
    { id: "innovation", name: "Innovation and digital services", description: "Compare innovation indicators, digital skills, public services and technology use.", match: /innovation|digital|online|technology|electronic|mobile phone/i },
  ],
  ai: [
    { id: "model-performance", name: "AI model performance", description: "Compare AI models and agents across distinct benchmark tasks and editions.", match: /livebench|swe-bench|model.*benchmark|coding agents/i },
    { id: "computing", name: "Computing power and infrastructure", description: "Compare computing capacity, supercomputer performance, power and data centres.", match: /compute|computing|supercomputer|top500|green500|hpcg|data center|cluster/i },
    { id: "adoption-investment", name: "AI adoption and investment", description: "Compare use of AI, private investment, skills demand and development of AI systems.", match: /adoption|investment|using ai|ai skills|large-scale ai|generative ai/i },
  ],
  energy: [
    { id: "electricity", name: "Electricity generation and prices", description: "Compare electricity generation by source, supply and prices across markets.", match: /electricity|electric power|electricity generation/i },
    { id: "natural-capital", name: "Natural resources and capital", description: "Compare estimates of natural resource and ecosystem wealth, preserving their original accounting basis.", match: /natural capital|produced capital|ecosystem/i },
    { id: "fuels", name: "Fossil fuels and energy", description: "Compare oil, natural gas, coal, fuel prices and energy production and consumption.", match: /oil|gas|coal|fuel|energy|petroleum/i },
    { id: "industry", name: "Manufacturing and industry", description: "Compare vehicle and industrial production, mining and manufacturing.", match: /vehicle|manufactur|mining|industrial|metal|production/i },
  ],
  education: [
    { id: "universities", name: "Universities and research", description: "Compare universities, higher education institutions and research measures.", match: /university|universities|higher education|research|tertiary/i },
    { id: "schooling", name: "Schools and learning", description: "Compare schooling participation, completion, learning outcomes and educational attainment.", match: /school|learning|education|literacy|student|teacher|pisa|attainment|enrol|enroll/i },
  ],
  society: [
    { id: "health", name: "Health and healthcare", description: "Compare health outcomes, healthcare access, mortality and health spending.", match: /health|mortality|life expectancy|hospital|disease|death|medical|birth|nutrition/i },
    { id: "population", name: "Population and demographics", description: "Compare population, age groups, migration, household and urbanization measures.", match: /population|demograph|migration|refugee|urban|rural|fertility|age |household/i },
    { id: "safety-governance", name: "Safety and governance", description: "Compare public safety, justice, governance and institutions.", match: /crime|homicide|gun|government|governance|justice|law|violence|safety|peace|military/i },
  ],
  markets: [
    { id: "stocks-companies", name: "Stock markets and companies", description: "Compare stock exchanges, company valuations and listed companies.", match: /stock|market cap|listed compan|companies|equity/i },
    { id: "financial-markets", name: "Financial markets and investment", description: "Compare financial activity, investment and market indicators.", match: /fund|invest|financial|bond|insurance|credit|bank|market/i },
  ],
};

export type DirectoryTopic = { id: string; name: string; description: string; category: string; rankings: Ranking[] };
const MINIMUM = 4;
const topicCache = new WeakMap<Ranking[], DirectoryTopic[]>();

// Partition once before pagination, preserving the existing order within each group.
function prioritizeIndexable(rankings: Ranking[]): Ranking[] {
  const primary: Ranking[] = [];
  const remaining: Ranking[] = [];
  for (const ranking of rankings) {
    if (isIndexable(ranking)) primary.push(ranking);
    else remaining.push(ranking);
  }
  return primary.concat(remaining);
}

/** One primary subject per unscoped ranking, using observed catalog titles; small groups stay in the category. */
export function directoryTopics(): DirectoryTopic[] {
  const rankings = allRankings();
  const cached = topicCache.get(rankings);
  if (cached) return cached;
  const result: DirectoryTopic[] = [];
  for (const category of CATEGORIES) {
    const topics = (rules[category.id] ?? []).map(({ match, ...rule }) => ({ ...rule, match, category: category.id, rankings: [] as Ranking[] }));
    const rest: Ranking[] = [];
    for (const ranking of rankings.filter(r => !r.scope && r.category === category.id)) {
      const topic = topics.find(t => t.match.test(ranking.title));
      if (topic) topic.rankings.push(ranking);
      else rest.push(ranking);
    }
    const substantial = topics.filter(t => t.rankings.length >= MINIMUM);
    for (const small of topics.filter(t => t.rankings.length < MINIMUM)) rest.push(...small.rankings);
    result.push(...substantial.map(({ match: _match, ...topic }) => topic));
    // The existing category covers small collections. A residual hub is useful only when there are several other subject hubs.
    if (substantial.length && rest.length >= MINIMUM) result.push({
      id: "other", name: `Other ${category.name.toLowerCase()} measures`, category: category.id,
      description: `Explore additional ${category.name.toLowerCase()} datasets with their individual reference periods and sources.`, rankings: rest,
    });
  }
  for (const topic of result) topic.rankings = prioritizeIndexable(topic.rankings);
  topicCache.set(rankings, result);
  return result;
}
export const categoryTopics = (id: string) => directoryTopics().filter(t => t.category === id);
export const topicPath = (topic: Pick<DirectoryTopic, "category" | "id">) => `/directory/${topic.category}/${topic.id}`;
export const DIRECTORY_PAGE_SIZE = 120;
export function categoryRankings(id: string): Ranking[] {
  const rankings = rankingsIn(id)
    .filter(r => id !== "world" || !r.scope)
    .sort((a, b) => Number(Boolean(a.scope)) - Number(Boolean(b.scope)));
  return prioritizeIndexable(rankings);
}
export const directoryCountries = () => countryCodes().map(code => ({ code, ...countryInfo(code) })).sort((a,b) => (a.name ?? a.code).localeCompare(b.name ?? b.code));
export const topicCategory = (topic: DirectoryTopic) => getCategory(topic.category)!;
