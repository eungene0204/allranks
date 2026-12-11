// Adaptive narrative: which analyses a ranking page tells, and in what order. Every page used to print every analysis that
// applied (gap at the top → regions → top-10% share → top vs bottom → another measure) in one fixed order, so thousands of pages
// read like the same generated report. Here each candidate analysis ("beat") carries a role and a strength computed from its own
// numbers (src/lib/explainer.ts, src/lib/narrative.ts), and the page tells one argument:
//   main finding → the evidence that backs it → the twist that cuts against it → next questions.
// Weak beats are not printed in the story; they stay on the page, folded under "More from the numbers". So both the order and
// the length of the story follow the data: a list with one striking pattern gets a short story, a rich one gets a longer one.

export type BeatRole = "evidence" | "twist";
export type Beat = { key: string; role: BeatRole; score: number };
export type StoryPlan<B extends Beat> = {
  /** The strongest pattern: the first section after Key Takeaways. */
  lead?: B;
  /** Strong patterns that support or extend it, strongest first. */
  evidence: B[];
  /** The strongest result that cuts against the obvious reading (another measure, per person, income outliers). */
  twist?: B;
  /** Everything that did not make the story, strongest first: shown folded. */
  more: B[];
};

/** A beat below this strength is not part of the story. */
export const STRONG = 0.45;
/** A beat at or above this strength earns the story one more slot of evidence. */
export const VERY_STRONG = 0.7;
const MAX_EVIDENCE = 3;

export function planStory<B extends Beat>(beats: B[]): StoryPlan<B> {
  // Stable sort: equal scores keep the order they were given in.
  const sorted = [...beats].sort((a, b) => b.score - a.score);
  const strong = sorted.filter((b) => b.score >= STRONG);
  const lead = strong.find((b) => b.role === "evidence") ?? strong[0];
  const twist = strong.find((b) => b !== lead && b.role === "twist");
  const rest = strong.filter((b) => b !== lead && b !== twist && b.role === "evidence");
  // Length follows the evidence: one supporting beat, plus one for every very strong beat, at most three.
  const budget = Math.min(MAX_EVIDENCE, 1 + rest.filter((b) => b.score >= VERY_STRONG).length);
  const evidence = lead ? rest.slice(0, budget) : [];
  const told = new Set<B>([...(lead ? [lead] : []), ...evidence, ...(twist ? [twist] : [])]);
  return { lead, evidence, twist, more: sorted.filter((b) => !told.has(b)) };
}
