import { formatValue, ranked, valueDigits } from "./format.ts";
import { rankingEntity } from "./entity.ts";
import { classifySemantics } from "./semantics.ts";
import type { Ranking } from "./types";

// "Guess first" quiz on the home page: one ranking's #1 and three plausible wrong answers, in a shuffled order. The reader
// picks one before the answer shows each option's real place. Every world country ranking with a single #1 can be a quiz
// (`quizRankings`); the page shows a random one (`/api/guess-quiz`). Pure: the same seed always gives the same quiz.

/** Hand-written questions for widely known rankings, in the words a reader uses; every other ranking gets `autoQuestion`. */
const QUESTIONS: Record<string, string> = {
  "big-mac": "Which country do you think has the most expensive Big Mac?",
  happiness: "Which country do you think is the happiest in the world?",
  "gdp-per-capita": "Which country do you think has the highest GDP per person?",
  "gdp-growth": "Which country do you think has the fastest-growing economy?",
  "internet-speed-fixed": "Which country do you think has the fastest home broadband?",
  "internet-speed-mobile": "Which country do you think has the fastest mobile internet?",
  "corruption-perceptions": "Which country do you think is seen as the least corrupt?",
  "press-freedom-index": "Which country do you think has the freest press?",
  "military-spending": "Which country do you think spends the biggest share of its economy on the military?",
  inflation: "Which country do you think has the highest inflation?",
  unemployment: "Which country do you think has the highest unemployment rate?",
  gasoline: "Which country do you think has the most expensive gasoline?",
  population: "Which country do you think has the most people?",
  "pet-cat-ownership": "In which country do you think the most households have a cat?",
};

export type QuizOption = { name: string; flag: string; country: string; rank: number; value: string; correct: boolean };
export type GuessQuiz = { rankingId: string; rankingTitle: string; question: string; hint?: string; n: number; period: string; options: QuizOption[] };

/** Small stable hash: the same seed always picks the same ranking and order. */
function hash(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function shuffle<T>(xs: T[], seed: string): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = hash(`${seed}:${i}`) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The question for any ranking. Hand-written where there is one; otherwise the ranking named by its own title, because a
 * measure noun cut out of a title can change its meaning ("population ages 75-79, female" → "population ages 75-79").
 * `hint` then says which end is #1, so an ascending list is not read as "highest".
 */
export function autoQuestion(r: Ranking): { question: string; hint?: string } {
  if (QUESTIONS[r.id]) return { question: QUESTIONS[r.id] };
  return {
    question: `Which country do you think ranks #1 in “${r.title}”?`,
    hint: `#1 has the ${r.order === "asc" ? "lowest" : "highest"} value · ${r.unit}`,
  };
}

/** Titles longer than this read as a data-catalogue label, not a question. */
const MAX_TITLE = 90;
const SKIP_TYPES = new Set(["binary-indicator", "local-currency-amount"]);

/** Rankings that can be a quiz: world lists of countries with one #1 (no tie) and at least 12 rows to draw wrong answers from. */
export function quizEligible(r: Ranking): boolean {
  if (r.scope || r.entityType || r.multi || rankingEntity(r).kind !== "country" || (!QUESTIONS[r.id] && r.title.length > MAX_TITLE) || r.unit === "yes/no (1=yes)" || SKIP_TYPES.has(classifySemantics(r).type)) return false;
  const rows = ranked(r).filter((e) => e.country);
  return rows.length >= 12 && rows[0].rank === 1 && rows.filter((e) => e.rank === 1).length === 1;
}

function quizFor(r: Ranking, seed: string, known: Set<string>): GuessQuiz | null {
  if (!quizEligible(r)) return null;
  const { question, hint } = autoQuestion(r);
  const rows = ranked(r).filter((e) => e.country);
  const [leader] = rows;
  // Wrong answers: one close contender (#2–#4), then two from #2–#15, well-known countries first (a big economy is the guess
  // a reader reaches for, as the US for the Big Mac), so the miss teaches something.
  const near = rows.filter((e) => e.rank >= 2 && e.rank <= 4);
  const pool = rows.filter((e) => e.rank >= 2 && e.rank <= 15);
  const first = shuffle(near, `${seed}:${r.id}:near`)[0];
  if (!first) return null;
  const rest = pool.filter((e) => e !== first);
  const famous = shuffle(rest.filter((e) => known.has(e.country)), `${seed}:${r.id}:famous`);
  const others = shuffle(rest.filter((e) => !known.has(e.country)), `${seed}:${r.id}:others`);
  const wrong = [first, ...famous, ...others].slice(0, 3);
  if (wrong.length < 3) return null;
  const fmt = { prefix: r.prefix, suffix: r.suffix, decimals: r.decimals, unit: r.unit, digits: valueDigits(r) };
  const options = shuffle([leader, ...wrong], `${seed}:${r.id}:order`).map((e) => ({
    name: e.name, flag: e.flag, country: e.country, rank: e.rank, value: formatValue(fmt, e.value), correct: e === leader,
  }));
  return { rankingId: r.id, rankingTitle: r.title, question, ...(hint ? { hint } : {}), n: rows.length, period: String(r.asOf ?? r.year), options };
}

// "Well-known" = the 30 largest economies by nominal GDP, read from the catalogue rather than a hand list.
function knownCountries(rankings: Ranking[]) {
  const gdp = rankings.find((r) => r.id === "gdp-nominal");
  return new Set(gdp ? ranked(gdp).slice(0, 30).map((e) => e.country) : []);
}

/** Every ranking that can be asked, hand-written questions first. */
export function quizRankings(rankings: Ranking[]): Ranking[] {
  const ok = rankings.filter(quizEligible);
  return [...ok.filter((r) => QUESTIONS[r.id]), ...ok.filter((r) => !QUESTIONS[r.id])];
}

/** The quiz for one seed: the seed picks the ranking from the pool and shuffles its options. `exclude`: ids the page already tells. */
export function guessQuiz(rankings: Ranking[], seed: string, exclude: string[] = []): GuessQuiz | null {
  const pool = quizRankings(rankings).filter((r) => !exclude.includes(r.id));
  if (!pool.length) return null;
  const known = knownCountries(rankings);
  const start = hash(seed) % pool.length;
  for (let i = 0; i < Math.min(pool.length, 20); i++) {
    const quiz = quizFor(pool[(start + i) % pool.length], seed, known);
    if (quiz) return quiz;
  }
  return null;
}
