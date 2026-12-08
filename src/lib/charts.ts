import "server-only";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { columnDay } from "./columns";
import { getRanking } from "./data";
import { eligible, PILLARS, type DailyChart } from "./daily-chart";
import { rankingHeadline } from "./story";
import { SITE_URL } from "./site";

const DIR = path.join(process.cwd(), "data", "charts");

/** Daily charts written by scripts/daily-chart.mts, newest first, joined to their public ranking. */
export function publishedCharts() {
  const today = columnDay();
  let files: string[] = [];
  try { files = readdirSync(DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse(); } catch { /* no charts yet */ }
  return files.flatMap((file) => {
    const chart = JSON.parse(readFileSync(path.join(DIR, file), "utf8")) as DailyChart;
    const ranking = chart.date <= today ? getRanking(chart.rankingId) : undefined;
    if (!ranking || !eligible(ranking)) return [];
    const card = (format: "wide" | "square" | "portrait" | "story") =>
      `/ranking/${encodeURIComponent(ranking.id)}/card?format=${format}&template=${chart.template}&story=snapshot`;
    return [{ ...chart, ranking, headline: rankingHeadline(ranking), pillarName: PILLARS[chart.pillar].name, card, url: `${SITE_URL}/ranking/${encodeURIComponent(ranking.id)}` }];
  });
}
export type PublishedChart = ReturnType<typeof publishedCharts>[number];
