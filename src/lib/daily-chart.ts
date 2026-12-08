import { ranked } from "./format.ts";
import { isPopularRanking } from "./home-rankings.ts";
import type { Ranking } from "./types";
import { isAdditive, pickViz, topShare } from "./viz.ts";

// Fully automatic "Daily Chart" selection (docs/daily-charts.md). Pure and deterministic: the same catalog,
// date and history always give the same pick, so the prebuild step, CI and a rerun agree. Shared by
// scripts/daily-chart.mts (writes data/charts/<date>.json) and the site (reads it).

export type Pillar = "money" | "tech" | "people" | "energy" | "culture";
export type DailyChart = {
  date: string;
  rankingId: string;
  pillar: Pillar;
  template: "bars" | "leader";
  /** Why the picker chose it, for the record and for debugging. */
  reason: string;
  selectedBy: "auto-v1";
};

export const PILLARS: Record<Pillar, { name: string; categories: string[] }> = {
  money: { name: "Money & Markets", categories: ["economy", "markets"] },
  tech: { name: "Tech & AI", categories: ["tech", "ai"] },
  people: { name: "People & Society", categories: ["society", "education"] },
  energy: { name: "Energy & Resources", categories: ["energy"] },
  culture: { name: "Culture & Everyday", categories: ["entertainment", "everyday", "world"] },
};

/** Sunday … Saturday (Asia/Seoul calendar day). Weekends take the strongest chart of any pillar. */
const PILLAR_BY_WEEKDAY: (Pillar | null)[] = [null, "money", "tech", "people", "energy", "culture", null];

const REPEAT_DAYS = 180;
const MIN_ENTRIES = 8;

export const pillarOf = (category: string): Pillar =>
  (Object.keys(PILLARS) as Pillar[]).find((p) => PILLARS[p].categories.includes(category)) ?? "culture";

/** Card fonts (Inter) cover Latin, Greek and Cyrillic; anything else would render as empty boxes. */
const CARD_SAFE = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{Zs}\p{S}\p{M}]*$/u;
export const cardSafe = (r: Ranking) => CARD_SAFE.test(r.title) && ranked(r).slice(0, 20).every((e) => CARD_SAFE.test(e.name));

const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 864e5);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Small stable hash so equally good candidates rotate by date instead of always resolving the same way. */
function jitter(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

export function eligible(r: Ranking) {
  return !r.scope && r.items.length >= MIN_ENTRIES && r.unit !== "yes/no (1=yes)" && pickViz(r) !== null && cardSafe(r);
}

/** How strong a one-image story this ranking makes; reasons are kept for the record. */
export function chartScore(r: Ranking, date: string): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const year = Number(date.slice(0, 4));
  const dataYear = Math.max(r.year, r.editionYear ?? 0);
  if (dataYear >= year) { score += 3; reasons.push("current-year data"); }
  else if (dataYear === year - 1) { score += 2; reasons.push("last-year data"); }
  else if (dataYear < year - 3) score -= 2;
  if (isPopularRanking(r.id)) { score += 3; reasons.push("high-interest topic"); }
  if (r.id.startsWith("wbx-")) score -= 3; // thousands of narrow World Bank indicators; fine to browse, weak as a headline
  const e = ranked(r);
  const [a, b] = e;
  if (r.order === "desc" && isAdditive(r) && topShare(r) >= 0.4) { score += 2; reasons.push("concentrated: top 3 hold a large share"); }
  if (a && b && a.value > 0 && b.value > 0) {
    const ratio = r.order === "asc" ? b.value / a.value : a.value / b.value;
    if (ratio >= 1.5 && !/rank|score|index|rating/i.test(`${r.unit} ${r.title}`)) { score += 2; reasons.push("clear leader"); }
  }
  if (e.length >= 15 && e.length <= 250) score += 1;
  return { score, reasons };
}

const templateFor = (r: Ranking): DailyChart["template"] => (pickViz(r) === "podium" ? "leader" : "bars");

/**
 * Today's pick: an eligible public ranking from the weekday's pillar, not featured in the last 180 days and not from
 * yesterday's category, with the best score (ties broken by a date-seeded jitter). Returns null if nothing qualifies.
 */
/**
 * `headlineKind` (optional): the kind of finding a ranking's headline is (src/lib/insight-engine.ts). When given, a candidate whose
 * headline is the same kind as yesterday's ("leader-gap" two days running) is skipped, so the card's sentence pattern changes daily.
 */
export function pickDailyChart(date: string, rankings: Ranking[], history: DailyChart[], headlineKind?: (r: Ranking) => string | undefined): DailyChart | null {
  const today = dayNumber(date);
  const recent = new Set(history.filter((h) => today - dayNumber(h.date) < REPEAT_DAYS && h.date !== date).map((h) => h.rankingId));
  const yesterday = history.find((h) => dayNumber(h.date) === today - 1);
  const yesterdayCategory = yesterday && rankings.find((r) => r.id === yesterday.rankingId)?.category;
  const yesterdayRanking = yesterday && rankings.find((r) => r.id === yesterday.rankingId);
  const yesterdayKind = yesterdayRanking && headlineKind?.(yesterdayRanking);
  const pool = rankings.filter((r) => eligible(r) && !recent.has(r.id) && r.category !== yesterdayCategory && (!yesterdayKind || headlineKind!(r) !== yesterdayKind));
  const pillar = PILLAR_BY_WEEKDAY[weekday(date)];
  const inPillar = pillar ? pool.filter((r) => pillarOf(r.category) === pillar) : pool;
  const candidates = inPillar.length ? inPillar : pool;
  let best: { r: Ranking; total: number; reasons: string[] } | undefined;
  for (const r of candidates) {
    const { score, reasons } = chartScore(r, date);
    const total = score + jitter(`${date}:${r.id}`) * 1.5;
    if (!best || total > best.total) best = { r, total, reasons };
  }
  if (!best) return null;
  return {
    date,
    rankingId: best.r.id,
    pillar: pillarOf(best.r.category),
    template: templateFor(best.r),
    reason: best.reasons.join("; ") || "best available score",
    selectedBy: "auto-v1",
  };
}
