import snapshots from "../../data/seo-snapshots.json" with { type: "json" };
import type { Ranking } from "./types";

// The manifest hashes actual stored content, excluding repeated fetch times.
// A dated editorial addition applies only to the pages receiving substantive new analysis.
const manifest = snapshots as Record<string, { lastModified: string }>;
const analysisModified: Record<string,string> = {
  "in-literacy-rate-2011": "2026-12-18",
  "wbx-gfdd-ei-09": "2026-12-18",
};

export function rankingLastModified(id: string): string | undefined {
  const snapshot = manifest[id]?.lastModified;
  const analysis = analysisModified[id];
  return snapshot && analysis ? (snapshot > analysis ? snapshot : analysis) : snapshot ?? analysis;
}
export function contentModified(r: Pick<Ranking, "id" | "updatedAt">): string {
  return rankingLastModified(r.id) ?? r.updatedAt;
}
