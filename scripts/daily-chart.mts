// Daily Chart automation (docs/daily-charts.md).
//   node scripts/daily-chart.mts            → write today's pick (Asia/Seoul) if missing
//   node scripts/daily-chart.mts --date 2026-12-08
//   node scripts/daily-chart.mts --check    → validate existing picks only (prebuild)
//   prebuild: writes only when ALLRANKS_DAILY_CHART=1 (set by the midnight job), so local builds never add files.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Ranking } from "../src/lib/types.ts";
import { eligible, pickDailyChart, type DailyChart } from "../src/lib/daily-chart.ts";
import { extractInsights } from "../src/lib/insight-engine.ts";

const DIR = "data/charts";
const args = process.argv.slice(2);
const read = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const isPublic = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);

const rankings = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => read<Ranking>(`data/rankings/${f}`)).filter(isPublic);
const byId = new Map(rankings.map((r) => [r.id, r]));
mkdirSync(DIR, { recursive: true });
const files = readdirSync(DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const history = files.map((f) => read<DailyChart>(path.join(DIR, f)));

// Check every stored pick: right file name, a public ranking that still qualifies.
const errors: string[] = [];
for (const [i, c] of history.entries()) {
  if (`${c.date}.json` !== files[i]) errors.push(`${files[i]}: date field ${c.date} does not match file name`);
  const r = byId.get(c.rankingId);
  if (!r) errors.push(`${files[i]}: ranking ${c.rankingId} is not public (the site skips this day)`);
  else if (!eligible(r)) errors.push(`${files[i]}: ranking ${c.rankingId} no longer qualifies for a card`);
}
// A missing ranking only hides one archived day; warn instead of failing the build.
if (errors.length) console.warn(`Daily charts: ${errors.length} warning(s)\n  ${errors.join("\n  ")}`);

const prebuild = args.includes("--prebuild");
if (args.includes("--check") || (prebuild && process.env.ALLRANKS_DAILY_CHART !== "1")) {
  console.log(`Daily charts: ${history.length} stored pick(s) checked`);
  process.exit(0);
}

const date = args.includes("--date") ? args[args.indexOf("--date") + 1] : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw new Error(`Bad --date: ${date}`);
const file = path.join(DIR, `${date}.json`);
if (existsSync(file)) {
  console.log(`Daily chart ${date} already exists: ${read<DailyChart>(file).rankingId}`);
  process.exit(0);
}
const countries = new Map(read<{ code: string; name: string; region: string; independent?: boolean }[]>("data/countries.json").map((c) => [c.code, c]));
// The headline's kind of finding, so two days in a row never use the same sentence pattern.
const headlineKind = (r: Ranking) => extractInsights(r, (code) => countries.get(code))[0]?.kind;
const pick = pickDailyChart(date, rankings, history.filter((h) => h.date < date), headlineKind);
if (!pick) throw new Error(`No eligible ranking for the ${date} daily chart`);
writeFileSync(file, `${JSON.stringify(pick, null, 2)}\n`);
console.log(`Daily chart ${date}: ${pick.rankingId} (${pick.pillar}, ${pick.template}) — ${pick.reason}`);
