// LLM editorial pass (language only). For each ranking's generated headline, Claude
//   1. grades it (accuracy against the computed facts, clarity, interest, risk of misreading) and names any problem, and
//   2. may propose a rewrite that keeps every number and name.
// The model never computes: it gets the facts the engine computed and may only reword them. A rewrite is accepted only if
// src/lib/headline-polish.ts `checkPolish` passes (same numbers, same names, no causal or value words, not longer).
//
// Run:   npm run editorial:llm -- [--limit 30] [--ids a,b] [--apply]
//        Without --apply it writes reports/llm-editorial.json only. With --apply, accepted rewrites scoring ≥ 4 on accuracy and
//        clarity are stored in data/editorial/headline-polish.json, which the site applies while the engine text is unchanged.
// Auth:  ant auth login   # or set ANTHROPIC_API_KEY.   Model: LLM_EDITORIAL_MODEL (default claude-opus-5-5).
import Anthropic from "@anthropic-ai/sdk";
import { betaJSONSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { extractInsights } from "../src/lib/insight-engine.ts";
import { classifySemantics, SEMANTIC_LABEL, semanticReading } from "../src/lib/semantics.ts";
import { checkPolish, type PolishEntry } from "../src/lib/headline-polish.ts";
import { isPopularRanking } from "../src/lib/home-rankings.ts";
import { THEMES } from "../src/lib/themes.ts";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const limit = Number(arg("limit") ?? 30);
const apply = process.argv.includes("--apply");
const model = process.env.LLM_EDITORIAL_MODEL ?? "claude-opus-5-5";

const read = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const countries = new Map(read<{ code: string; name: string; region: string }[]>("data/countries.json").map((c) => [c.code, c]));
const isPublic = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);
const all = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => read<Ranking>(`data/rankings/${f}`)).filter(isPublic);
const themeIds = new Set(THEMES.flatMap((t) => t.rankingIds));
const ids = arg("ids")?.split(",");
const pool = ids ? all.filter((r) => ids.includes(r.id)) : all.filter((r) => isPopularRanking(r.id) || themeIds.has(r.id)).slice(0, limit);

const SYSTEM = `You are the copy editor of AllRanks, a site of data rankings. Each request gives one ranking, the facts its engine computed, and the headline the engine wrote from them.

Grade the headline from 1 to 5 on:
- accuracy: it states only what the facts say, with the right kind of number (a price is not a score, output per person is not income, a share of a total is not a share of the world unless the facts say so);
- clarity: a general reader understands it on first reading;
- interest: it leads with what is surprising or useful rather than restating the table's first row;
- misreading_risk: 5 means a reader is unlikely to draw a wrong conclusion (cause, quality, or a comparison the data cannot support).
List concrete problems, if any.

Then you may propose a rewrite of the headline. Rules for the rewrite: keep every number exactly as written (same digits, units and symbols) and every country or entry name; add no number, no cause or explanation, and no praise or blame; one sentence, no final full stop, no longer than the original by more than a few words. Leave the rewrite empty when the headline is already good. A program checks these rules and discards rewrites that break them.`;

const SCHEMA = {
  type: "object",
  properties: {
    accuracy: { type: "integer", minimum: 1, maximum: 5 },
    clarity: { type: "integer", minimum: 1, maximum: 5 },
    interest: { type: "integer", minimum: 1, maximum: 5 },
    misreading_risk: { type: "integer", minimum: 1, maximum: 5 },
    problems: { type: "array", items: { type: "string" } },
    rewrite: { type: "string" },
  },
  required: ["accuracy", "clarity", "interest", "misreading_risk", "problems", "rewrite"],
  additionalProperties: false,
} as const;

function brief(r: Ranking) {
  const s = classifySemantics(r);
  const insights = extractInsights(r, (c) => countries.get(c)).slice(0, 4);
  return {
    headline: insights[0]?.text ?? r.title,
    names: insights[0]?.focus ?? [],
    prompt: [
      `Ranking: ${r.title} (${r.items.length} entries, ${r.asOf ?? r.year}). Unit: ${r.unit}. Source: ${r.source.name}.`,
      `Kind of number: ${SEMANTIC_LABEL[s.type]} (confidence ${s.confidence.toFixed(2)}). ${semanticReading(s)}`,
      `Computed findings, best first:`,
      ...insights.map((i, k) => `${k + 1}. ${i.text} [facts: ${JSON.stringify(i.metrics)}]`),
      ``,
      `Headline to review: ${insights[0]?.text ?? r.title}`,
    ].join("\n"),
  };
}

if (!pool.length) { console.error("No rankings selected."); process.exit(1); }
const client = new Anthropic();
const report: unknown[] = [];
const accepted: Record<string, PolishEntry> = {};
let failed = 0;
for (const r of pool) {
  const b = brief(r);
  try {
    const msg = await client.beta.messages.parse({
      model,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaJSONSchemaOutputFormat(SCHEMA) },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: b.prompt }],
    });
    if (msg.stop_reason === "refusal" || !msg.parsed_output) { failed++; report.push({ id: r.id, headline: b.headline, error: msg.stop_reason }); continue; }
    const out = msg.parsed_output;
    const verdict = out.rewrite ? checkPolish(b.headline, out.rewrite, b.names) : { ok: false as const, reason: "no rewrite proposed" };
    report.push({ id: r.id, headline: b.headline, ...out, rewriteAccepted: verdict.ok, rewriteRejectedBecause: verdict.ok ? undefined : verdict.reason });
    if (verdict.ok && out.accuracy >= 4 && out.clarity >= 4) accepted[r.id] = { original: b.headline, polished: out.rewrite.trim(), names: b.names, model: msg.model, reviewedAt: new Date().toISOString().slice(0, 10), scores: { accuracy: out.accuracy, clarity: out.clarity, interest: out.interest, misreading_risk: out.misreading_risk } };
    console.log(`${r.id}: accuracy ${out.accuracy} clarity ${out.clarity} interest ${out.interest} risk ${out.misreading_risk}${verdict.ok ? " · rewrite accepted" : ""}`);
  } catch (e) {
    failed++;
    // Missing credentials surface as a plain Error from the client before any request is sent.
    if (e instanceof Anthropic.AuthenticationError || (e instanceof Error && !(e instanceof Anthropic.APIError) && /authentication method/i.test(e.message))) { console.error("No Claude API credentials: run `ant auth login` or set ANTHROPIC_API_KEY."); process.exit(2); }
    if (e instanceof Anthropic.APIError) report.push({ id: r.id, headline: b.headline, error: `${e.status} ${e.message}` });
    else throw e;
  }
}
writeFileSync("reports/llm-editorial.json", JSON.stringify({ model, generatedAt: new Date().toISOString(), reviewed: report.length, failed, results: report }, null, 1) + "\n");
const scored = report.filter((x): x is { accuracy: number; clarity: number } => typeof (x as { accuracy?: number }).accuracy === "number");
const mean = (k: "accuracy" | "clarity") => (scored.reduce((s, x) => s + x[k], 0) / Math.max(1, scored.length)).toFixed(2);
console.log(`Reviewed ${report.length} headlines (${failed} failed): mean accuracy ${mean("accuracy")}, clarity ${mean("clarity")}; ${Object.keys(accepted).length} rewrites passed the guard → reports/llm-editorial.json`);
if (apply) {
  const file = "data/editorial/headline-polish.json";
  const stored = existsSync(file) ? read<Record<string, PolishEntry>>(file) : {};
  writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries({ ...stored, ...accepted }).sort(([a], [b]) => a.localeCompare(b))), null, 1) + "\n");
  console.log(`Stored ${Object.keys(accepted).length} rewrites in ${file}.`);
}
