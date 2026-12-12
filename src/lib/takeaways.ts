// "Key Takeaways" under the hero chart: up to three findings. The insight engine's findings come first (src/lib/insight-engine.ts,
// tiers.ts, rank-pairs.ts via src/lib/narrative.ts), then the explainer's (src/lib/explainer.ts): income, population,
// representation, breaks and concentration, which the chart alone does not show. No podium or median filler: both are on screen.

const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

const WORD_NUMBER: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };
/** The facts a sentence names: its numbers (words read as digits) and proper names, without the "#1" and "top 10" every list has. */
function facts(s: string): { all: Set<string>; names: Set<string>; numbers: string[] } {
  const words = s.replace(/[#,]/g, "").split(/[\s;:()]+/).map((w) => w.replace(/[.’'s]+$/, ""));
  const names = new Set(words.slice(1).filter((w) => /^[A-Z][a-z]/.test(w) && !["The", "In", "Across", "Among", "Per", "Richer", "Poorer"].includes(w)));
  const numbers = words.map((w) => WORD_NUMBER[w.toLowerCase()] ?? w).filter((w) => /^\d+(?:\.\d+)?%?$/.test(w) && w !== "1" && w !== "10");
  return { all: new Set([...names, ...numbers]), names, numbers };
}

/** Same finding in other words ("Six of the top 10 countries are in Europe" / "Six of the first 10 are in Europe, although …"):
 *  at least two shared facts, one of them a name, covering at least half of the shorter sentence's facts. */
export function sameFinding(a: string, b: string): boolean {
  const x = facts(a), y = facts(b);
  const shared = [...x.all].filter((f) => y.all.has(f));
  // Each with its own number and a name the other lacks: two facts about one country, not one fact twice.
  const apart = (p: typeof x, q: typeof x) => p.numbers.length > 0 && [...p.names].some((n) => !q.names.has(n));
  if (apart(x, y) && apart(y, x) && !x.numbers.some((n) => y.numbers.includes(n))) return false;
  const small = Math.min(x.all.size, y.all.size);
  return shared.length >= 2 && shared.some((f) => x.names.has(f)) && shared.length >= small / 2;
}

/** Does the headline already say this? Same names with no number in common is another fact about them: "account for 58%" does
 *  not say "4.5 times as many". */
export function headlineSays(headline: string, finding: string): boolean {
  const a = facts(headline).numbers, b = facts(finding).numbers;
  return sameFinding(headline, finding) && !(a.length && b.length && !a.some((n) => b.includes(n)));
}

/** Up to three distinct findings, in the order given; a later sentence restating an earlier finding is skipped, and so is
 *  one restating anything in `told` (the page's headline: Key Takeaways add findings, they do not repeat the H1). */
export function keyTakeawayPoints(parts: string[], told: string[] = []): string[] {
  const out: string[] = [];
  const said = told.filter(Boolean).map(sentence);
  for (const p of [...new Set(parts.filter(Boolean).map(sentence))]) {
    if (out.length >= 3) break;
    if (said.some((t) => t === p || headlineSays(t, p))) continue;
    if (!out.some((o) => sameFinding(o, p))) out.push(p);
  }
  return out;
}
