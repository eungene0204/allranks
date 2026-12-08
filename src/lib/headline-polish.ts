// Guard for language-only edits to generated headlines (scripts/llm-editorial.mts). The engine computes every number and
// name; a model may only reword. A rewrite is accepted only if it carries exactly the same numbers and every named entry,
// adds no causal or value words, and stays about as short. Pure: used by the script and by the site at render time.

const NUM = /[-−]?\$?\d[\d,]*(?:\.\d+)?(?:[%×BMK]|\s?(?:billion|million|trillion))?/g;
const numbers = (t: string) => (t.match(NUM) ?? []).map((x) => x.replace(/[,−\s]/g, (c) => (c === "−" ? "-" : ""))).sort();
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "twice", "half", "third", "quarter"];
const numberWords = (t: string) => WORDS.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(t)).sort();
const CAUSAL = /\bbecause\b|\bcaus(?:e|es|ed)\b|\bdue to\b|\bdrives?\b|\bleads to\b|\bthanks to\b|\bresult(?:s|ed)? (?:of|in)\b/i;
const JUDGEMENT = /\b(?:best|worst|better|worse|good|bad|impressive|alarming|dominat\w*|crush\w*|stunning)\b/i;

export type PolishVerdict = { ok: true } | { ok: false; reason: string };

export function checkPolish(original: string, candidate: string, names: string[]): PolishVerdict {
  const c = candidate.trim();
  if (!c || c === original) return { ok: false, reason: "empty or unchanged" };
  if (numbers(c).join("|") !== numbers(original).join("|")) return { ok: false, reason: `numbers differ: ${numbers(original)} → ${numbers(c)}` };
  if (numberWords(c).join("|") !== numberWords(original).join("|")) return { ok: false, reason: "number words differ" };
  const missing = names.filter((n) => original.includes(n) && !c.includes(n));
  if (missing.length) return { ok: false, reason: `names dropped: ${missing.join(", ")}` };
  if (CAUSAL.test(c) && !CAUSAL.test(original)) return { ok: false, reason: "adds a causal claim" };
  if (JUDGEMENT.test(c) && !JUDGEMENT.test(original)) return { ok: false, reason: "adds a value judgement" };
  if (c.length > original.length * 1.25 + 10) return { ok: false, reason: "longer than the original" };
  if (/[.!?]$/.test(c) || c.includes("\n")) return { ok: false, reason: "must be one sentence without final punctuation" };
  return { ok: true };
}

/** Stored polish: applied only while the engine still writes `original` (a data update makes the entry stale, never wrong). */
export type PolishEntry = { original: string; polished: string; names: string[]; model: string; reviewedAt: string; scores?: Record<string, number> };

export function applyPolish(engineText: string, entry: PolishEntry | undefined): string {
  if (!entry || entry.original !== engineText) return engineText;
  return checkPolish(entry.original, entry.polished, entry.names).ok ? entry.polished : engineText;
}
