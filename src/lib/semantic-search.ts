import type { Ranking } from "./types";
import { classifySemantics, SEMANTIC_LABEL, type SemanticType } from "./semantics.ts";
import { isPopularRanking } from "./home-rankings.ts";

// Meaning-based search: finds rankings for a question ("where is life expensive", "richest countries", "AI chips") even when no
// title contains the words. Two signals, both explainable:
//   1. Concepts: a small vocabulary maps everyday words to semantic types and subject terms (src/lib/semantics.ts).
//   2. Lexical similarity: TF-IDF cosine between the query and each ranking's title, definition, unit and measure name.
// No embedding model is loaded at runtime; this is the deterministic stand-in, with the matched concept shown as the reason.

type Concept = { words: RegExp; types?: SemanticType[]; perCapita?: boolean; terms: string[]; label: string };
const CONCEPTS: Concept[] = [
  { words: /\b(?:expensive|cheap|costs?|prices?|cost of living|affordab\w*|pricey)\b/, types: ["product-price"], terms: ["price", "inflation", "cost"], label: "prices and the cost of living" },
  { words: /\b(?:rich|richest|wealthy|wealth|poor|poorest|prosper\w*|income|well-off)\b/, types: ["income"], perCapita: true, terms: ["gdp per", "income per", "household spending", "millionaires", "billionaires", "wealth"], label: "income and wealth" },
  { words: /\b(?:big|biggest|largest) econom\w*|\beconomy\b|\boutput\b/, types: ["economic-output"], terms: ["gdp", "gni", "economies"], label: "size of the economy" },
  { words: /\b(?:ai|artificial intelligence|machine learning|chips?|gpus?|compute)\b/, terms: ["ai", "supercomput", "computing", "data cent", "h100"], label: "AI and computing" },
  { words: /\b(?:energy|power|electricity|oil|gas|coal|renewables?|solar|wind)\b/, types: ["production", "consumption", "capacity"], terms: ["electricity", "oil", "renewable", "energy", "coal", "solar", "wind", "gas"], label: "energy" },
  { words: /\b(?:safe|safest|safety|crime|violen\w*|dangerous|murder|homicides?|guns?)\b/, terms: ["homicide", "peace", "crime", "violence"], label: "safety and violence" },
  { words: /\b(?:health\w*|sick|disease|live longest|longevity|life)\b/, terms: ["life expectancy", "mortality", "health", "survival"], label: "health" },
  { words: /\b(?:smart\w*|educat\w*|schools?|universit\w*|students?|literacy)\b/, terms: ["education", "school", "pisa", "literacy", "universit"], label: "education" },
  { words: /\b(?:old|older|oldest|young|youngest|ag(?:e|e)ing|aging|elderly|retire\w*)\b/, terms: ["aged 65", "older", "oldest", "youngest", "dependency", "elderly", "median age"], label: "age of the population" },
  { words: /\b(?:happy|happiest|happiness|wellbeing|well-being)\b/, terms: ["happiness", "life-evaluation"], label: "happiness" },
  { words: /\b(?:free|freedom|democra\w*|corrupt\w*|press)\b/, types: ["composite-score"], terms: ["freedom", "corruption", "democracy", "rule of law"], label: "freedom and governance" },
  { words: /\b(?:fast|fastest|speed|internet|broadband|online)\b/, types: ["performance"], terms: ["internet", "speed", "broadband"], label: "internet" },
  { words: /\b(?:growing|growth|booming|shrinking)\b/, types: ["growth-rate"], terms: ["growth"], label: "growth" },
  { words: /\b(?:stocks?|markets?|shares|invest\w*|venture)\b/, types: ["market-valuation", "investment-flow"], terms: ["stock", "market", "investment"], label: "markets and investment" },
  { words: /\b(?:crowded|dense|density|populous|people)\b/, types: ["population", "density"], terms: ["population", "density"], label: "population" },
];

const tokens = (t: string) => (t.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w));
const STOP = new Set(["the", "of", "in", "by", "and", "per", "to", "for", "on", "at", "as", "or", "a", "an", "is", "are", "which", "where", "what", "who", "how", "most", "countries", "country", "world", "with", "highest", "lowest", "largest", "ranking", "rankings", "has", "have"]);

type Doc = { r: Ranking; tf: Map<string, number>; text: string; name: string; prior: number };
let cache: { key: string; docs: Doc[]; idf: Map<string, number> } | undefined;

function index(rankings: Ranking[]) {
  // Callers filter a fresh array per request; the index is rebuilt only when the set of rankings changes.
  const key = `${rankings.length}:${rankings[0]?.id}:${rankings.at(-1)?.id}:${rankings[0]?.updatedAt}`;
  if (cache?.key === key) return cache;
  const docs = rankings.map((r) => {
    const s = classifySemantics(r);
    const text = `${r.title} ${r.short ?? ""} ${r.desc} ${r.unit} ${s.measure ?? ""} ${SEMANTIC_LABEL[s.type]}`.toLowerCase();
    const tf = new Map<string, number>();
    for (const w of tokens(text)) tf.set(w, (tf.get(w) ?? 0) + 1);
    // Concept terms are matched on the name only (definitions mention "cost" or "age" in passing). A small prior lifts the
    // editorially curated rankings (those with a written measure name) over database series with the same words.
    const name = `${r.title} ${r.short ?? ""} ${s.measure ?? ""}`.toLowerCase();
    const prior = (isPopularRanking(r.id) ? 0.15 : 0) + (/^(?:wbx?|wdi)-/.test(r.id) ? 0 : 0.1);
    return { r, tf, text, name, prior };
  });
  const df = new Map<string, number>();
  for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = new Map([...df].map(([w, k]) => [w, Math.log(docs.length / k)]));
  cache = { key, docs, idf };
  return cache;
}

export type SemanticHit = { ranking: Ranking; reason: string; score: number };

/** Rankings related to the query by meaning, best first, with the reason they matched. */
export function semanticSearch(query: string, rankings: Ranking[], limit = 12): SemanticHit[] {
  const q = query.toLowerCase().trim();
  if (q.length < 2) return [];
  const { docs, idf } = index(rankings);
  const concepts = CONCEPTS.filter((c) => c.words.test(q));
  const qt = tokens(q);
  const qv = new Map<string, number>();
  for (const w of qt) qv.set(w, (qv.get(w) ?? 0) + (idf.get(w) ?? 0));
  const qn = Math.sqrt([...qv.values()].reduce((s, v) => s + v * v, 0));
  const hits: SemanticHit[] = [];
  for (const d of docs) {
    // Cosine between TF-IDF vectors (query terms only contribute; other terms only lengthen the document vector).
    let dot = 0;
    for (const [w, x] of qv) dot += x * (d.tf.get(w) ?? 0) * (idf.get(w) ?? 0);
    const dn = Math.sqrt([...d.tf].reduce((s, [w, k]) => s + (k * (idf.get(w) ?? 0)) ** 2, 0));
    const lexical = qn && dn ? dot / (qn * dn) : 0;
    const s = classifySemantics(d.r);
    let concept = 0, why = "";
    for (const c of concepts) {
      const typeHit = c.types?.includes(s.type) && (c.perCapita === undefined || s.perCapita === c.perCapita || s.type !== "economic-output");
      const perCapitaHit = c.perCapita && s.type === "economic-output" && s.perCapita;
      const termHit = c.terms.some((t) => d.name.includes(t));
      const v = (typeHit || perCapitaHit ? 0.5 : 0) + (termHit ? 0.4 : 0);
      if (v > concept) { concept = v; why = `About ${c.label}`; }
    }
    if (concept + lexical < 0.25) continue;
    const score = concept + lexical + d.prior;
    hits.push({ ranking: d.r, score, reason: why || "Similar wording in the title or definition" });
  }
  // Prefer world rankings and the latest edition when scores tie closely.
  return hits.sort((a, b) => b.score - a.score + ((a.ranking.scope ? 0.05 : 0) - (b.ranking.scope ? 0.05 : 0)) || b.ranking.year - a.ranking.year).slice(0, limit);
}
