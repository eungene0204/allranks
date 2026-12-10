// "Key Takeaways" under the hero chart: up to three findings. The insight engine's findings come first (src/lib/insight-engine.ts,
// tiers.ts, rank-pairs.ts via src/lib/narrative.ts), then the explainer's (src/lib/explainer.ts): income, population,
// representation, breaks and concentration, which the chart alone does not show. No podium or median filler: both are on screen.

const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** Up to three distinct findings, in the order given. */
export function keyTakeawayPoints(parts: string[]): string[] {
  return [...new Set(parts.filter(Boolean).map(sentence))].slice(0, 3);
}
