// Repetition guard for the opening screen (FR: one fact, one telling). A figure like "3.8×", "58%", "$9.04" or "1.32M" restates
// the headline when its number already appears in the headline's text ("3.8 times as much", "account for 58%"): the page
// then shows the number once, in the headline, with the chart right under it as the proof. Pure; checked by insights-check.

/** The number a figure shows, without its unit or decoration: "3.8×" → "3.8", "$1,234" → "1234", "58%" → "58". */
export function figureNumber(value: string): string | undefined {
  const m = /-?\d[\d,]*(?:\.\d+)?/.exec(value);
  return m ? m[0].replace(/,/g, "") : undefined;
}

/** True when the headline already states the figure's number (as a whole token: "58" does not match "158" or "5.8"). */
export function figureInHeadline(value: string, headline: string): boolean {
  const n = figureNumber(value);
  if (!n) return false;
  const numbers = [...headline.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].map((x) => x[0].replace(/,/g, ""));
  return numbers.includes(n);
}
