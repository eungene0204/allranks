// One way to count places: tied entries share the first place (13, 13, 15) in the tables and in every analysis (FR-184). The
// analyses that recount places inside a shared sample once printed the rounded average of a tie, so a shared #13 read "#14".
// Recounts every such place from the raw rows with code independent of the engine.
// Run: npm run ranks:check (also part of prebuild).
import type { Ranking } from "../src/lib/types.ts";
import { allRankings, countryInfo, getRanking } from "../src/lib/data.ts";
import { crossInsights } from "../src/lib/cross-insights.ts";
import { rankingExplainer } from "../src/lib/explainer.ts";
import { positions } from "../src/lib/history-insights.ts";
import { leaderSplits } from "../src/lib/home-contrasts.ts";
import { countryInText } from "../src/lib/insight-engine.ts";
import { rankingDivergences } from "../src/lib/rank-pairs.ts";
import { rankingTiers } from "../src/lib/tiers.ts";

const rankings = allRankings();
const failures: string[] = [];
let checked = 0;
const name = (c: string) => countryInfo(c)?.name;
const rows = (r: Ranking) => new Map(r.items.flatMap((i) => (i.country ? [[i.country, i.value] as const] : [])));
/** 1 + the countries of the sample strictly ahead. `highFirst` ignores the list's own order (#1 = highest value). */
function place(r: Ranking, sample: string[], code: string, highFirst = false) {
  const v = rows(r), mine = v.get(code)!;
  return 1 + sample.filter((c) => (r.order === "asc" && !highFirst ? v.get(c)! < mine : v.get(c)! > mine)).length;
}
const shared = (a: Ranking, b: Ranking) => { const vb = rows(b); return [...rows(a).keys()].filter((c) => vb.has(c)); };
/** Countries of the sample level with this one, itself included. */
const level = (r: Ranking, sample: string[], code: string) => { const v = rows(r); return sample.filter((c) => v.get(c) === v.get(code)).length; };
function expect(where: string, shown: number, want: number) { checked++; if (shown !== want) failures.push(`${where}: shows #${shown}, the tables count #${want}`); }

const gdp = getRanking("gdp-per-capita")!;
const codeOf = new Map(gdp.items.map((i) => [countryInText(name(i.country!) ?? i.name).toLowerCase(), i.country!]));
for (const r of rankings) {
  const divergences = rankingDivergences(r, getRanking);
  for (const d of divergences) {
    const both = shared(r, d.other);
    for (const x of d.biggest) if (level(r, both, x.code) > 3 || level(d.other, both, x.code) > 3) failures.push(`${r.id} vs ${d.other.id}: singles out ${x.code}, whose place more than three share`);
    for (const x of [...d.rows, ...d.biggest]) {
      expect(`${r.id} vs ${d.other.id}, ${x.code}`, x.here, place(r, both, x.code));
      expect(`${d.other.id} beside ${r.id}, ${x.code}`, x.there, place(d.other, both, x.code));
    }
  }
  const income = rankingExplainer(r, countryInfo, { tiers: rankingTiers(r), divergences, lookup: getRanking }).flatMap((s) => s.paragraphs).filter((p) => p.includes(" by GDP per person"));
  if (!income.length) continue;
  const both = shared(r, gdp);
  for (const p of income) {
    const found = [...p.matchAll(/(?:^|, | and )(?:The other way round, )?((?:(?!, | is #).)+?) is #(\d+) (here but #(\d+) by GDP per person|by GDP per person but #(\d+) here)/g)];
    if (found.length !== (p.match(/ is #\d+/g) ?? []).length) failures.push(`${r.id}: could not read every place in "${p}"`);
    for (const [, who, first, , gdpPlace, herePlace] of found) {
      const code = codeOf.get(who.toLowerCase()) ?? codeOf.get(who.toLowerCase().split(" and ").at(-1)!);
      if (!code) { failures.push(`${r.id}: no country "${who}"`); continue; }
      if (level(r, both, code) > 3) failures.push(`${r.id} income: singles out ${who}, whose place more than three share`);
      expect(`${r.id} income, ${who}`, Number(herePlace ?? first), place(r, both, code));
      expect(`${r.id} GDP per person, ${who}`, Number(gdpPlace ?? first), place(gdp, both, code));
    }
  }
}
for (const s of leaderSplits(rankings, name)) {
  const both = shared(s.a, s.b);
  expect(`split ${s.a.id}/${s.b.id}`, s.leaderAOnB, place(s.b, both, s.leaderA.code, true));
  expect(`split ${s.b.id}/${s.a.id}`, s.leaderBOnA, place(s.a, both, s.leaderB.code, true));
}
const codeByName = new Map(gdp.items.map((i) => [name(i.country!), i.country!]));
// A bounded pool, as the pages use: the rankings that belong to a hand-picked pair's categories would be thousands of pairs.
const pool = rankings.filter((r) => !r.scope && !/^(?:wbx?|wdi)-/.test(r.id) && rows(r).size >= 40).slice(0, 150);
for (const x of crossInsights(pool, name).filter((i) => i.kind === "pattern-breaker")) {
  const code = codeByName.get(x.focus[0]);
  if (!code) continue;
  const both = shared(x.a, x.b);
  expect(`pattern ${x.a.id}/${x.b.id}, ${x.focus[0]}`, x.metrics.ra!, place(x.a, both, code, true));
  expect(`pattern ${x.b.id}/${x.a.id}, ${x.focus[0]}`, x.metrics.rb!, place(x.b, both, code, true));
}
// Yearly places and movers (src/lib/ranking-history.ts) read the publisher's series, so only their counting rule is checked.
const tie = positions(new Map([["A", 9], ["B", 5], ["C", 5], ["D", 1]]), ["A", "B", "C", "D"], "desc", (c) => c);
if ([...tie.values()].join() !== "1,2,2,4") failures.push(`history positions: ${[...tie.values()].join()}`);

console.log(`Tied places: ${checked} recounted across ${rankings.length} rankings; ${failures.length} errors.`);
if (failures.length) { console.error(failures.slice(0, 50).join("\n")); process.exitCode = 1; }
