import { isCountryList } from "./entity.ts";
import { formatValue, ranked } from "./format.ts";
import { allowsMultiple, countryInText, possessive, profileRanking, times } from "./insight-engine.ts";
import { classifySemantics, LOW_CONFIDENCE } from "./semantics.ts";
import type { RankedEntry, Ranking } from "./types";

// A story only two rankings can tell together: the "leader flip". In one table country X is first and Y close behind; in
// another table of the same theme the order of the two rivals flips, often by a much wider margin. ("China lists 188 AI
// supercomputers to the United States' 105, but the United States has 8.6 times China's AI computing power.") It shows that
// two measures of one subject answer different questions. Pure arithmetic on stored rows (scripts can import it).
// Gates, so the comparison is fair and the sentence reads right:
//   · both country lists of additive amounts (counts, totals) where "N times" is meaningful, never shares, scores or rates
//   · both measures confidently classified (the question names them), periods at most one year apart
//   · X is the sole #1 of A and in the top 3 of B; Y is the sole #1 of B and in the top 3 of A
//   · X leads Y in A by at least 10%, and Y leads X in B by at least 1.5×

export type FlipSide = { code: string; name: string; flag: string };
export type FlipBar = { side: FlipSide; value: number; formatted: string };
export type LeaderFlip = {
  a: Ranking; b: Ranking;
  /** #1 in A, and #1 in B. */
  x: FlipSide; y: FlipSide;
  barsA: [FlipBar, FlipBar]; barsB: [FlipBar, FlipBar];
  measureA: string; measureB: string;
  /** X's lead in A and Y's lead in B, as multiples. */
  multipleA: number; multipleB: number;
  question: string;
  /** "8.6×" */
  figure: string;
  conclusion: string;
  score: number;
};

const MIN_LEAD_A = 1.1;
const MIN_LEAD_B = 1.5;

const HAVING = new Set(["count", "capacity", "population", "wealth"]);
type Measure = { name: string; having: boolean };

function eligible(r: Ranking): Measure | undefined {
  if (!isCountryList(r) || !allowsMultiple(r)) return;
  const p = profileRanking(r);
  if (p.kind !== "quantity" || !p.additive || p.negatives || r.order === "asc") return;
  const s = classifySemantics(r);
  return s.confidence >= LOW_CONFIDENCE && s.measure ? { name: s.measure, having: HAVING.has(s.type) } : undefined;
}

const sole = (rows: RankedEntry[]) => (rows[0] && rows[0].country && rows[1]?.rank !== 1 ? rows[0] : undefined);
const side = (x: RankedEntry): FlipSide => ({ code: x.country!, name: x.name, flag: x.flag });
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function flip(a: Ranking, b: Ranking, ma: Measure, mb: Measure): LeaderFlip | undefined {
  const measureA = lowerFirst(ma.name), measureB = lowerFirst(mb.name);
  if (Math.abs(a.year - b.year) > 1) return;
  const ra = ranked(a), rb = ranked(b);
  const xa = sole(ra), yb = sole(rb);
  if (!xa || !yb || xa.country === yb.country) return;
  const ya = ra.slice(0, 3).find((e) => e.country === yb.country);
  const xb = rb.slice(0, 3).find((e) => e.country === xa.country);
  if (!ya || !xb || ya.value <= 0 || xb.value <= 0) return;
  const multipleA = xa.value / ya.value, multipleB = yb.value / xb.value;
  // Told from the narrower lead to the wider one, so the second table is the punchline.
  if (multipleA < MIN_LEAD_A || multipleB < MIN_LEAD_B || multipleB < multipleA) return;
  const x = side(xa), y = side(yb);
  const bar = (r: Ranking, e: RankedEntry): FlipBar => ({ side: side(e), value: e.value, formatted: formatValue(r, e.value) });
  const X = countryInText(x.name), Y = countryInText(y.name);
  const m = `${times(multipleB)}×`;
  return {
    a, b, x, y, measureA, measureB, multipleA, multipleB,
    barsA: [bar(a, xa), bar(a, ya)], barsB: [bar(b, xb), bar(b, yb)],
    question: ma.having && mb.having ? `But does having more ${measureA} mean having more ${measureB}?` : `But does leading on ${measureA} mean leading on ${measureB}?`,
    figure: m,
    conclusion: `On ${measureB}, ${Y} records about ${times(multipleB)} times ${possessive(X)} figure, although ${X} leads on ${measureA} (${formatValue(a, xa.value)} to ${formatValue(a, ya.value)}). The two tables measure different things, and the leader changes with the measure.`,
    // A narrow first lead overturned by a wide second one is the strongest flip; two views from one source and one snapshot
    // (facilities counted vs their capacity) beat a pair from different publishers.
    score: Math.log(multipleA) + Math.log(multipleB) + (a.source.name === b.source.name && (a.asOf ?? a.year) === (b.asOf ?? b.year) ? 10 : 0),
  };
}

/** The strongest leader flip among a theme's rankings, or undefined when no pair passes the gates. */
export function themeLeaderFlip(rankings: Ranking[]): LeaderFlip | undefined {
  const pool = rankings.map((r) => ({ r, m: eligible(r) })).filter((x): x is { r: Ranking; m: Measure } => Boolean(x.m));
  let best: LeaderFlip | undefined;
  for (const A of pool) for (const B of pool) {
    if (A.r === B.r) continue;
    const f = flip(A.r, B.r, A.m, B.m);
    if (f && (!best || f.score > best.score)) best = f;
  }
  return best;
}
