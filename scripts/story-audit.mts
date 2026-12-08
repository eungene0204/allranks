// Visual-storytelling audit: runs the site's own headline, discovery, history, tier and format functions over every public
// ranking and counts the defects the storytelling requirements name (docs/visual-storytelling.md). Same script before and after
// a change, so the numbers compare.
//   npm run story:audit                     engine-level metrics for every ranking (no network)
//   npm run story:audit -- --history        also fetch each publisher's annual series (World Bank / OWID; cached on disk)
//   npm run story:audit -- --json out.json  write every failing case
//   npm run story:audit -- --examples 5     print up to N examples per metric
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { allRankings, countryInfo } from "../src/lib/data.ts";
import { formatValue, ranked } from "../src/lib/format.ts";
import { allLatestRankings } from "../src/lib/home-rankings.ts";
import { entityNoun } from "../src/lib/insight-engine.ts";
import { rankingTiers } from "../src/lib/tiers.ts";
import { rankingDiscoveries, rankingStory, rankingTakeaways } from "../src/lib/story.ts";
import { pickViz } from "../src/lib/viz.ts";
import { buildRankingArticle } from "../src/lib/ranking-article.ts";
import { articleContext } from "../src/lib/editorial-data.ts";
import type { Ranking } from "../src/lib/types.ts";
import * as viz from "../src/lib/viz.ts";

const args = process.argv.slice(2);
const withHistory = args.includes("--history");
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : undefined;
const examples = args.includes("--examples") ? Number(args[args.indexOf("--examples") + 1]) : 3;

// Disk cache for the publishers' annual series, so a rerun compares the same inputs and does not refetch ~1,700 files.
const CACHE = path.join(os.tmpdir(), "allranks-story-audit-cache");
if (withHistory) {
  mkdirSync(CACHE, { recursive: true });
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const file = path.join(CACHE, createHash("sha1").update(url).digest("hex"));
    if (existsSync(file)) return new Response(readFileSync(file));
    const res = await real(url, { signal: AbortSignal.timeout(60000) });
    const body = Buffer.from(await res.arrayBuffer());
    if (res.ok) writeFileSync(file, body);
    return new Response(body, { status: res.status });
  }) as typeof fetch;
}

const rankings = allRankings();
const latest = new Set(allLatestRankings(rankings.filter((r) => !r.scope), 2026).map((r) => r.id));
const history = withHistory ? await import("../src/lib/ranking-history.ts") : undefined;

// Ground truth for "is this a list of countries", independent of the engine: no scope, multi or entity type, and at least 90% of the
// rows carry the country's own name.
const aliases = new Map((JSON.parse(readFileSync("data/countries.json", "utf8")) as { code: string; aliases?: string[] }[]).map((c) => [c.code, c.aliases ?? []]));
const isCountryList = (r: Ranking) => !r.scope && !r.multi && !r.entityType &&
  r.items.filter((i) => i.country && (countryInfo(i.country)?.name === i.name || aliases.get(i.country)!.includes(i.name))).length >= 0.9 * r.items.length;
const ORDINAL_TRUTH = /^(?:(?:world )?rank(?: position)?|chart position|1=highest performer|average league-table position|year)$/i;
const hasValues = (r: Ranking) => !ORDINAL_TRUTH.test(r.unit.trim());

// A displayed amount back to a number: "$301B", "1.2 trillion", "−4.5%", "22,005".
const SCALE: Record<string, number> = { K: 1e3, k: 1e3, M: 1e6, B: 1e9, T: 1e12, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
function parseShown(s: string): number | null {
  const m = /([-−])?[^\d−-]*?(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion|trillion|[KkMBT](?![a-z]))?/.exec(s);
  if (!m) return null;
  return (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, "")) * (m[3] ? SCALE[m[3]] : 1);
}
/** Every "from A to B (+P%)" in a sentence whose shown values do not give back P within ±5 points. */
function badChanges(text: string): string[] {
  const out: string[] = [];
  const re = /from ([^()]+?) to ([^()]+?) \(([+−-])([\d.,]+)%\)/g;
  for (const m of text.matchAll(re)) {
    const a = parseShown(m[1]), b = parseShown(m[2]);
    if (a === null || b === null || a === 0) { out.push(`${m[0]} (unparseable)`); continue; }
    const shown = (m[3] === "+" ? 1 : -1) * Number(m[4].replace(/,/g, ""));
    const recomputed = (b / a - 1) * 100;
    if (Math.abs(recomputed - shown) > 5) out.push(`${m[0]} → recomputed ${recomputed.toFixed(1)}%`);
  }
  return out;
}
// "0", "0.0", "$0.0B", "0.00%" — a printed value with no nonzero digit.
const looksZero = (s: string) => /\d/.test(s) && !/[1-9]/.test(s.replace(/\(.*?\)/g, ""));
const ZERO_TOKEN = /(?<![\d.,])[-−]?[$€£]?0\.0+(?!\d)\s?(?:[KMBT%]|million|billion|trillion)?/g;
const TOO_PRECISE_PCT = /\d\.\d{2,}%/;

type Case = { id: string; latest: boolean; detail: string };
const metrics = {
  countryMisuse: { label: "Non-country rankings that say “country”/“countries” in headline or body", cases: [] as Case[], of: 0 },
  topsList: { label: "Headline is “X tops this list” (all rankings)", cases: [] as Case[], of: 0 },
  topsListValued: { label: "Headline is “X tops this list” (rankings with real values)", cases: [] as Case[], of: 0 },
  changeRate: { label: "Change rates the shown values do not reproduce (±5 pts)", cases: [] as Case[], of: 0 },
  zeroShown: { label: "Nonzero values printed as zero (“$0.0B”)", cases: [] as Case[], of: 0 },
  pctPrecision: { label: "Percentages with two or more decimals in text", cases: [] as Case[], of: 0 },
  headlineTableMismatch: { label: "#1's value printed differently in headline and table", cases: [] as Case[], of: 0 },
  entryCount: { label: "Chart counts fewer entries than the page header, with no note", cases: [] as Case[], of: 0 },
  focusMismatch: { label: "Headline names an entry the chart does not highlight", cases: [] as Case[], of: 0 },
  historyMismatch: { label: "Change-over-time section: title is not the finding the chart highlights", cases: [] as Case[], of: 0 },
  dailyRepeat: { label: "Daily chart: same headline kind two days running", cases: [] as Case[], of: 0 },
};
type Key = keyof typeof metrics;
const hit = (k: Key, r: Ranking, detail: string) => metrics[k].cases.push({ id: r.id, latest: latest.has(r.id), detail });
const sampleOf: Record<Key, number> = Object.fromEntries(Object.keys(metrics).map((k) => [k, 0])) as Record<Key, number>;
const count = (k: Key, r: Ranking) => { metrics[k].of++; if (latest.has(r.id)) sampleOf[k]++; };

// Entries a chart actually draws, when it draws fewer than the table lists, and whether the chart says so.
const coverage = (viz as unknown as { chartCoverage?: (r: Ranking) => { shown: number; note: string | null } }).chartCoverage;
const DROPS_NONPOSITIVE = new Set(["waffle", "treemap", "regions"]);

let done = 0;
const queue = [...rankings];
async function work() {
  for (let r = queue.shift(); r; r = queue.shift()) {
    const story = rankingStory(r);
    const texts = [story.text, ...rankingDiscoveries(r).map((i) => i.text), ...rankingTakeaways(r)];
    const tiers = rankingTiers(r);
    if (tiers) texts.push(tiers.gap, tiers.geography, `${tiers.top.label} median ${tiers.top.formatted}`, `${tiers.bottom.label} median ${tiers.bottom.formatted}`);
    const header = `${r.items.length} ${entityNoun(r)}`;
    // The "Reading" section's prose (src/components/RankingReading.tsx): every string in the built article.
    const strings = (x: unknown): string[] => typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === "object" ? Object.values(x).flatMap(strings) : [];
    // Source notes quote the verifier's record ("checked names, countries and ranks"): provenance, not the page's own wording.
    const article = strings(buildRankingArticle(r, articleContext())).filter((t) => !/^Dataset-specific source note/.test(t) && t !== r.source.note && !/ - Wikipedia$/.test(t));
    let hist: Awaited<ReturnType<NonNullable<typeof history>["rankingHistoryStory"]>> = null;
    if (history) {
      // Same inputs as the page (rankingHistoryStory), without its 10-second render timeout, so every run compares the same set.
      const series = await history.annualSeries(r).catch(() => null);
      const { historyStory } = await import("../src/lib/history-insights.ts");
      const names = new Map((JSON.parse(readFileSync("data/countries.json", "utf8")) as { code: string; name: string }[]).map((c) => [c.code, c.name]));
      hist = series && historyStory(r, series.byYear, series.scale, (c) => names.get(c) ?? c);
      if (hist) texts.push(...hist.insights.map((i) => i.text));
    }

    if (!isCountryList(r)) {
      count("countryMisuse", r);
      // "country/territory labels" and "country or entity" describe the rows' country codes generically; they are not the entity noun.
      const bad = [header, ...texts, ...article].find((t) => /\bcountr(?:y|ies)\b/i.test(t.replace(/country\/territory labels?|share a country label|country or entity|cross-country|per country/gi, "")));
      if (bad) hit("countryMisuse", r, bad);
    }

    count("topsList", r);
    if (/tops this list|shares first place/.test(story.text)) hit("topsList", r, story.text);
    if (hasValues(r)) {
      count("topsListValued", r);
      if (/tops this list|shares first place/.test(story.text)) hit("topsListValued", r, story.text);
    }

    count("changeRate", r);
    const changes = texts.flatMap(badChanges);
    if (changes.length) hit("changeRate", r, changes[0]);

    count("zeroShown", r);
    const zeroItem = ranked(r).find((e) => e.value !== 0 && looksZero(formatValue(r, e.value)));
    const zeroText = texts.flatMap((t) => t.match(ZERO_TOKEN) ?? [])[0];
    const zeroTier = tiers && [tiers.top, tiers.bottom].find((t) => t.median !== 0 && looksZero(t.formatted));
    if (zeroItem) hit("zeroShown", r, `table: ${zeroItem.name} ${zeroItem.value} → ${formatValue(r, zeroItem.value)}`);
    else if (zeroTier) hit("zeroShown", r, `tiers: ${zeroTier.label} median ${zeroTier.median} → ${zeroTier.formatted}`);
    else if (zeroText) hit("zeroShown", r, `text: “${zeroText}” in ${texts.find((t) => t.includes(zeroText))}`);

    count("pctPrecision", r);
    const pct = [...texts, ...ranked(r).slice(0, 10).map((e) => formatValue(r, e.value))].find((t) => TOO_PRECISE_PCT.test(t));
    if (pct) hit("pctPrecision", r, pct);

    // The leader's value as the table prints it must appear verbatim when the headline quotes the leader's value.
    const [a] = ranked(r);
    count("headlineTableMismatch", r);
    if (a && story.text.includes(a.name)) {
      const shown = formatValue(r, a.value);
      const nums = story.text.match(/[-−]?[$€£#]?\d[\d,]*(?:\.\d+)?\s?(?:[KMBT%]|million|billion|trillion)?/g) ?? [];
      const sameNumber = nums.filter((n) => { const v = parseShown(n); return v !== null && Math.abs(v - (parseShown(shown) ?? NaN)) / Math.max(1e-9, Math.abs(v)) < 0.02; });
      // Same digits count as the same print ("1.21 million" in a sentence, "1.21M" in the table).
      if (sameNumber.length && !sameNumber.some((x) => parseShown(x) === parseShown(shown))) hit("headlineTableMismatch", r, `headline “${sameNumber[0]}” vs table “${shown}”`);
    }

    const kind = pickViz(r);
    count("entryCount", r);
    if (kind && DROPS_NONPOSITIVE.has(kind)) {
      const shown = coverage ? coverage(r).shown : r.items.filter((i) => i.value > 0).length;
      const note = coverage ? coverage(r).note : null;
      if (shown !== r.items.length && !note) hit("entryCount", r, `header ${header}; ${kind} draws ${shown}`);
    }

    count("focusMismatch", r);
    const named = ranked(r).filter((e) => e.name.length > 2 && new RegExp(`(?<![\\w])${e.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`).test(story.text)).map((e) => e.name);
    const shownFocus = story.focus.length ? story.focus : ranked(r).slice(0, 1).map((e) => e.name);
    const missing = named.filter((n) => !shownFocus.includes(n) && !named.some((m) => m !== n && m.includes(n)));
    if (missing.length) hit("focusMismatch", r, `“${story.text}” names ${missing.join(", ")}; chart highlights ${shownFocus.join(", ")}`);

    if (hist && hist.insights[0]) {
      count("historyMismatch", r);
      // The rendered section (src/components/RankingHistoryStory.tsx): its <h2> and the bump chart's highlighted lines.
      const hi = await import("../src/lib/history-insights.ts") as Record<string, unknown>;
      const section = hi.historySection as undefined | ((h: NonNullable<typeof hist>, s: number) => { title: string; focus: string[] } | null);
      const best = hist.insights[0];
      const { rankingInsightList } = await import("../src/lib/story.ts");
      const headScore = rankingInsightList(r)[0]?.score ?? 0;
      const lead = best.score > headScore;
      // Before historySection existed, the discovery slot's title was a topic label and the chart coloured the first step's lines.
      const shownSection = section ? section(hist, headScore)! : { title: lead ? best.text : `How the order changed since ${hist.from}`, focus: (hist.insights.filter((i) => i.score >= 0.5)[0] ?? best).focus };
      const { title, focus } = shownSection;
      // Names in the title, whole-word and not inside a longer name that is also there ("Guinea" in "Guinea-Bissau").
      const inTitle = hist.lines.map((l) => l.name).filter((n) => new RegExp(`(?<![\\w-])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`).test(title));
      const titleNames = inTitle.filter((n) => !inTitle.some((m) => m !== n && m.includes(n)));
      const finding = hist.insights.find((i) => i.text === title);
      const same = (x: string[], y: string[]) => x.length === y.length && x.every((v) => y.includes(v));
      if (!finding) hit("historyMismatch", r, `title “${title}” states no finding; chart highlights ${focus.join(", ") || "nothing"}`);
      else if (!same(focus, finding.focus) || titleNames.some((n) => !focus.includes(n))) hit("historyMismatch", r, `title “${title}”; chart highlights ${focus.join(", ") || "nothing"}`);
      else if (["climber", "faller"].includes(finding.kind) && hist.insights.some((i) => i !== finding && ["climber", "faller"].includes(i.kind))) hit("historyMismatch", r, `climber and faller both found, chart shows ${focus.join(", ")}`);
    }
    if (++done % 500 === 0) process.stderr.write(`${done}/${rankings.length}\n`);
  }
}
await Promise.all(Array.from({ length: withHistory ? 8 : 1 }, work));

// Daily chart: consecutive days whose card headlines are the same kind of finding — the stored archive, and the next 60 days as the
// picker would choose them now (src/lib/daily-chart.ts; a picker that takes a headline-kind function avoids repeats).
{
  const { pickDailyChart } = await import("../src/lib/daily-chart.ts");
  const { rankingInsightList } = await import("../src/lib/story.ts");
  const byId = new Map(rankings.map((r) => [r.id, r]));
  const kind = (r: Ranking) => rankingInsightList(r)[0]?.kind;
  type Pick = { date: string; rankingId: string };
  const dir = "data/charts";
  const stored = (await import("node:fs")).readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")));
  const repeats = (picks: Pick[]) => picks.filter((p, i) => i > 0 && byId.get(p.rankingId) && byId.get(picks[i - 1].rankingId) && kind(byId.get(p.rankingId)!) === kind(byId.get(picks[i - 1].rankingId)!)).map((p) => `${p.date} ${p.rankingId} (${kind(byId.get(p.rankingId)!)})`);
  const simulated = [...stored];
  const start = new Date(`${stored.at(-1)?.date ?? "2026-12-08"}T00:00:00Z`);
  for (let d = 1; d <= 60; d++) {
    const date = new Date(start.getTime() + d * 864e5).toISOString().slice(0, 10);
    const pick = (pickDailyChart as (...a: unknown[]) => Pick | null)(date, rankings, simulated, kind);
    if (pick) simulated.push(pick);
  }
  const archive = repeats(stored), next = repeats(simulated.slice(stored.length - 1));
  metrics.dailyRepeat = { label: "Daily chart: same headline kind two days running (archive · next 60 days)", cases: [...archive, ...next].map((detail) => ({ id: "daily", latest: false, detail })), of: stored.length - 1 + 60 } as never;
  console.error(`daily archive repeats ${archive.length}/${stored.length - 1}, simulated repeats ${next.length}/60`);
}

const pct = (k: number, n: number) => (n ? `${((k / n) * 100).toFixed(1)}%` : "—");
console.log(`Story audit · ${rankings.length} public rankings · latest sample ${latest.size}${withHistory ? " · with history" : ""}\n`);
console.log("| Metric | All | Latest sample |\n|---|---|---|");
for (const [k, m] of Object.entries(metrics) as [Key, (typeof metrics)[Key]][]) {
  const s = m.cases.filter((c) => c.latest).length;
  console.log(`| ${m.label} | ${m.cases.length} / ${m.of} (${pct(m.cases.length, m.of)}) | ${s} / ${sampleOf[k]} (${pct(s, sampleOf[k])}) |`);
}
for (const [k, m] of Object.entries(metrics)) {
  if (!m.cases.length || !examples) continue;
  console.log(`\n${k}:`);
  for (const c of [...m.cases.filter((x) => x.latest), ...m.cases.filter((x) => !x.latest)].slice(0, examples)) console.log(`  ${c.id}: ${c.detail}`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(metrics, null, 1));
