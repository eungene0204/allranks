// Recomputes the home page's contrasts (src/lib/home-contrasts.ts) from the raw rows with independent code and prints them.
// Run: npm run home:contrasts (also part of prebuild). Every printed rank must match a plain recount over the shared sample.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { homeContrasts, leaderSplits, homeContrastPicks } from "../src/lib/home-contrasts.ts";
import { countryValues } from "../src/lib/ranking-correlations.ts";

const dir = new URL("../data/rankings/", import.meta.url);
const rankings: Ranking[] = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
const countries = JSON.parse(readFileSync(new URL("../data/countries.json", import.meta.url), "utf8")) as { code: string; name: string }[];
const name = (c: string) => countries.find((x) => x.code === c)?.name;

// Independent recount: 1 + the number of shared countries strictly ahead (no ties allowed for printed positions).
function rankOf(r: Ranking, code: string, shared: string[]) {
  const v = countryValues(r)!;
  const mine = v.get(code)!;
  const ahead = shared.filter((c) => (r.order === "asc" ? v.get(c)! < mine : v.get(c)! > mine)).length;
  const tied = shared.filter((c) => c !== code && v.get(c)! === mine).length;
  return { rank: ahead + 1, tied };
}

const contrasts = homeContrasts(rankings, name);
assert(contrasts.length >= 3, "at least three contrasts to rotate");
for (const c of contrasts) {
  const shared = [...countryValues(c.a)!.keys()].filter((k) => countryValues(c.b)!.has(k));
  assert.equal(shared.length, c.n, `${c.a.id}/${c.b.id}: sample`);
  const a = rankOf(c.a, c.country.code, shared), b = rankOf(c.b, c.country.code, shared);
  assert.equal(a.tied, 0, `${c.a.id}: ${c.country.code} untied`);
  assert.equal(b.tied, 0, `${c.b.id}: ${c.country.code} untied`);
  assert.equal(c.ra, a.rank, `${c.a.id}: ${c.country.code} rank`);
  assert.equal(c.rb, b.rank, `${c.b.id}: ${c.country.code} rank`);
  assert(c.ra <= 5 && c.rb > c.n * 0.4, `${c.a.id}: contrast bounds`);
}
for (const s of leaderSplits(rankings, name)) {
  assert.notEqual(s.leaderA.code, s.leaderB.code, `${s.a.id}: different leaders`);
}
const verbose = process.argv.includes("--list");
if (verbose) {
  for (const c of contrasts) console.log(c.score.toFixed(2), `${c.country.name} #${c.ra} ${c.labelA} (${c.a.id}) vs #${c.rb}/${c.n} ${c.labelB} (${c.b.id})`);
  for (const s of leaderSplits(rankings, name)) console.log("split", `${s.leaderA.name} leads ${s.labelA} (#${s.leaderAOnB} on b); ${s.leaderB.name} leads ${s.labelB} (#${s.leaderBOnA} on a) n=${s.n}`);
  const today = new Date().toISOString().slice(0, 10);
  const p = homeContrastPicks(rankings, name, today);
  console.log("picks", today, p.hook?.country.name, p.hook?.a.id, "|", p.question?.country.name, p.question?.a.id, "|", p.splits.map((s) => s.a.id).join(","));
}
console.log(`home contrasts: ${contrasts.length} contrasts, ${leaderSplits(rankings, name).length} leader splits checked`);
