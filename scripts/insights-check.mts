// Data Validation Engine for the story layer: every headline and Discovery finding is recomputed from the raw rows with code
// independent of src/lib/insight-engine.ts, and the numbers printed in each sentence must match the recomputation.
// Run: npm run insights:check (also part of prebuild).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { extractInsights, discoveryInsights, type Insight } from "../src/lib/insight-engine.ts";
import { isAdditive } from "../src/lib/viz.ts";
import { historyStory } from "../src/lib/history-insights.ts";

const read = <T,>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const countries = new Map(read<{ code: string; name: string; region: string }[]>("data/countries.json").map((c) => [c.code, c]));
const isPublic = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);
const rankings = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => read<Ranking>(`data/rankings/${f}`)).filter(isPublic);

const close = (x: number, y: number) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
// Re-implemented on purpose (not imported): the check must not share the engine's arithmetic.
const mult = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString("en-US");
function q(asc: number[], p: number) {
  const pos = p * (asc.length - 1), lo = Math.floor(pos);
  return lo + 1 < asc.length ? asc[lo] + (pos - lo) * (asc[lo + 1] - asc[lo]) : asc[lo];
}

const failures: string[] = [];
let checked = 0;
for (const r of rankings) {
  if (r.items.length < 2) continue;
  const rows = [...r.items].sort((x, y) => (r.order === "asc" ? x.value - y.value : y.value - x.value) || x.name.localeCompare(y.name));
  const vals = rows.map((x) => x.value).sort((x, y) => x - y);
  const [a, b] = rows, z = rows.at(-1)!;
  const med = q(vals, 0.5);
  const names = new Set(r.items.map((x) => x.name));
  const all = extractInsights(r, (code) => countries.get(code));
  const shown = [all[0], ...discoveryInsights(all)].filter(Boolean) as Insight[];
  for (const i of shown) {
    checked++;
    const fail = (why: string) => failures.push(`${r.id} [${i.kind}] ${why}: ${i.text}`);
    if (/NaN|Infinity|undefined|null/.test([...names].reduce((t, name) => t.split(name).join(""), i.text))) fail("unprintable number");
    for (const name of i.focus) if (!names.has(name)) fail(`focus "${name}" is not an entry`);
    const has = (s: string) => { if (!i.text.includes(s)) fail(`text lacks recomputed "${s}"`); };
    const m = i.metrics;
    try {
      switch (i.kind) {
        case "leader-gap": {
          const ratio = r.order === "asc" ? b.value / a.value : a.value / b.value;
          assert(close(m.ratio, ratio), "ratio"); has(`${mult(ratio)}×`); break;
        }
        case "spread": {
          const hi = Math.max(...vals), lo = Math.min(...vals);
          assert(close(m.spread, hi / lo), "spread"); assert(vals.filter((v) => v === lo).length === 1, "unique lowest"); has(`${mult(hi / lo)}×`); break;
        }
        case "median-multiple": {
          const x = r.order === "asc" ? med / a.value : a.value / med;
          assert(close(m.median, med), "median"); assert(close(m.multiple, x), "multiple"); has(`${mult(x)}×`); break;
        }
        case "median-gap": assert(close(m.median, med), "median"); assert(close(m.gap, Math.abs(a.value - med)), "gap"); break;
        case "typical": assert(close(m.median, med), "median"); break;
        case "concentration": {
          assert(isAdditive(r) && vals[0] >= 0, "share chart on a non-additive or negative list");
          const desc = [...vals].reverse();
          const share = (desc[0] + desc[1] + desc[2]) / desc.reduce((s, v) => s + v, 0);
          assert(close(m.share, share), "share"); has(`${Math.round(share * 100)}%`); break;
        }
        case "shared-top": { const k = rows.filter((x) => x.value === a.value).length; assert.equal(m.tied, k); has(`${k} of ${rows.length}`); break; }
        case "sign-split": { const k = vals.filter((v) => v < 0).length; assert.equal(m.negatives, k); has(`${k} of ${rows.length}`); break; }
        case "binary": { const k = vals.filter((v) => v === 1).length; assert.equal(m.yes, k); has(`${k} of ${rows.length}`); break; }
        case "regional-cluster": {
          const tally = new Map<string, number>();
          for (const x of rows.slice(0, 10)) { const g = countries.get(x.country ?? "")?.region; if (g) tally.set(g, (tally.get(g) ?? 0) + 1); }
          assert.equal(m.k, Math.max(...tally.values())); break;
        }
        case "country-concentration": {
          const tally = new Map<string, number>();
          for (const x of rows) if (x.country) tally.set(x.country, (tally.get(x.country) ?? 0) + 1);
          assert.equal(m.k, Math.max(...tally.values())); break;
        }
        case "outliers": {
          const lo = q(vals, 0.25), hi = q(vals, 0.75), iqr = hi - lo;
          for (const name of i.focus) {
            const v = r.items.find((x) => x.name === name)!.value;
            assert(r.order === "asc" ? v < lo - 3 * iqr : v > hi + 3 * iqr, `${name} is not beyond the 3×IQR fence`);
          }
          break;
        }
        case "near-tie": assert(close(m.ratio, a.value / b.value) || close(m.ratio, b.value / a.value), "ratio"); break;
        case "local-currency": case "ordinal": break;
      }
      // Arithmetic the requirements forbid: multiples of scores, indices, growth rates or national-currency amounts; shares of non-additive lists.
      if (i.text.includes("×") && /rank|score|index|rating|performer|celsius|fahrenheit|growth|change|inflation|interest|yield|return|balance/i.test(`${r.unit} ${r.title}`)) fail("multiple of a non-quantity");
      if (/\blcu\b|local currency/i.test(`${r.title} ${r.unit} ${r.source.name}`) && /×|% of the listed total/.test(i.text)) fail("compares national-currency amounts");
      if (i.text.includes("of the listed total") && !isAdditive(r)) fail("share of a non-additive list");
      if (z.value === a.value && i.kind !== "shared-top" && i.kind !== "binary" && i.kind !== "ordinal" && i.kind !== "local-currency" && /leads|lowest/.test(i.text) && !/share/.test(i.text)) fail("names a leader of a constant list");
    } catch (error) {
      fail((error as Error).message);
    }
  }
}
// Change-over-time findings need the publisher's annual series (fetched at render time), so their rules are checked here on a
// synthetic series with known answers: recounted positions, a new #1, the biggest climber, no "#1 every year" for a tie.
{
  const codes = Array.from({ length: 30 }, (_, i) => `C${String(i).padStart(2, "0")}`);
  const series = new Map<number, Map<string, number>>();
  for (let y = 2015; y <= 2025; y++) series.set(y, new Map(codes.map((c, i) => [c, 100 - i])));
  series.get(2025)!.set("C05", 200); // C05 climbs #6 → #1
  series.get(2025)!.set("C25", 99.5); // C25 climbs #26 → #3 (behind C05 and C00)
  series.get(2015)!.delete("C29"); // missing in the base year: excluded from the comparison
  const r = { id: "synthetic", title: "Synthetic", unit: "units", prefix: "", suffix: "", decimals: 1, order: "desc", year: 2025,
    items: codes.map((c) => ({ name: c, country: c, value: series.get(2025)!.get(c)! })) } as unknown as Ranking;
  const h = historyStory(r, series, 1, (c) => c);
  const kinds = new Map(h?.insights.map((i) => [i.kind, i]) ?? []);
  const expect = (ok: boolean, why: string) => { checked++; if (!ok) failures.push(`synthetic history: ${why}`); };
  expect(h?.from === 2015 && h.count === 29, `compares 29 countries from 2015 (got ${h?.from}, ${h?.count})`);
  expect(kinds.get("lead-change")?.text.startsWith("C05 has overtaken C00") === true, "new #1 is C05 over C00");
  expect(kinds.get("climber")?.text.startsWith("C25 climbed from #26 to #3") === true, `biggest climber C25 #26→#3 (${kinds.get("climber")?.text})`);
  expect(h?.insights[0].kind === "lead-change", "a new #1 outranks other change findings");
  const tied = new Map([...series].map(([y, v]) => [y, new Map([...v].map(([c, x]) => [c, c < "C03" ? 500 : x]))]));
  const ht = historyStory({ ...r, items: r.items.map((i) => ({ ...i, value: tied.get(2025)!.get(i.country!)! })) }, tied, 1, (c) => c);
  expect(!ht?.insights.some((i) => i.kind === "lead-change" || i.kind === "lead-held"), "no leader story when #1 is a tie");
}
console.log(`Insight check: ${checked} findings across ${rankings.length} public rankings; ${failures.length} errors.`);
if (failures.length) { console.error(failures.slice(0, 50).join("\n")); process.exitCode = 1; }
