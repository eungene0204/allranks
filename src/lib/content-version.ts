import snapshots from "../../data/seo-snapshots.json";
import type { Ranking } from "./types";

// When a ranking's public content last changed. `updatedAt` is the fetch or compile time written by the collector, and a later
// edit (e.g. adding Kosovo's row to 448 World Bank tables on 2026-12-10) can leave it unchanged. scripts/seo-snapshots.mts
// (prebuild) hashes every published ranking without `updatedAt` and records when the hash last changed; the sitemap and feed
// already use that date. The page byline and WebPage.dateModified use the later of the two, so all four agree.
const manifest = snapshots as Record<string, { lastModified: string }>;

export function contentModified(r: Pick<Ranking, "id" | "updatedAt">): string {
  const seen = manifest[r.id]?.lastModified;
  return seen && seen > r.updatedAt ? seen : r.updatedAt;
}
