// Adaptive narrative: which analyses a ranking page tells, and in what order. Every page used to print every analysis that
// applied (gap at the top → regions → top-10% share → top vs bottom → another measure) in one fixed order, so thousands of pages
// read like the same generated report. Here each candidate analysis ("beat") carries a role and a strength computed from its own
// numbers (src/lib/explainer.ts, src/lib/narrative.ts), and the page tells one argument:
//   main finding → everything else that is strong, the most striking first → next questions.
// What to disclose and when are one decision (FR-187): the result that cuts against the obvious reading (the twist) takes the
// place its strength earns instead of always closing the story, and descriptive analyses that nearly every list has (medians
// of the two ends) wait in the supplement unless the list has little else to say.
// Weak beats are not printed in the story; they stay on the page, folded under "More from the numbers". So both the order and
// the length of the story follow the data: a list with one striking pattern gets a short story, a rich one gets a longer one.

export type BeatRole = "evidence" | "twist";
/** `descriptive`: true of almost any list, so it is told only when fewer than two stronger analyses exist. */
export type Beat = { key: string; role: BeatRole; score: number; descriptive?: boolean };
export type StoryPlan<B extends Beat> = {
  /** The story in the order it is told: the main finding, then the rest from most to least striking. */
  scenes: B[];
  /** The scene that cuts against the obvious reading (another measure, per person, income outliers), wherever it falls. */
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
  const telling = sorted.filter((b) => b.score >= STRONG);
  const distinctive = telling.filter((b) => !b.descriptive);
  const strong = distinctive.length >= 2 ? distinctive : telling;
  // The main finding is a pattern of this list; the twist needs it told first to cut against.
  const lead = strong.find((b) => b.role === "evidence" && !b.descriptive) ?? strong.find((b) => b.role === "evidence") ?? strong[0];
  const twist = strong.find((b) => b !== lead && b.role === "twist");
  const rest = strong.filter((b) => b !== lead && b !== twist && b.role === "evidence");
  // Length follows the evidence: one supporting beat, plus one for every very strong beat, at most three.
  const budget = Math.min(MAX_EVIDENCE, 1 + rest.filter((b) => b.score >= VERY_STRONG).length);
  const told = new Set<B>([...(twist ? [twist] : []), ...rest.slice(0, budget)]);
  // On equal strength the twist comes first: it is listed first and the sort is stable.
  const scenes = lead ? [lead, ...[...told].sort((a, b) => b.score - a.score)] : [];
  return { scenes, twist, more: sorted.filter((b) => !scenes.includes(b)) };
}
