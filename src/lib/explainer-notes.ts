import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ExplainerSection } from "./explainer";

// Reviewed context sections for a ranking's explainer: what the rows cannot show (how a publisher weights its criteria, why a
// region leads). One file per ranking, data/editorial/explainers/<id>.json, checked by scripts/validate.mts. Only notes with
// `verified: true` and at least one source per section are shown, the same publishing rule as manual rankings (AGENTS.md).

export type ExplainerNote = ExplainerSection & {
  /** "first" (default), "after-geography" or "before-reading": where the section goes among the computed ones; "methodology"
   *  for a note on how the measure is defined or collected, which goes with the sources. */
  position?: "first" | "after-geography" | "before-reading" | "methodology";
  sources: { title: string; url: string }[];
  /** Headings of computed sections this note makes redundant (e.g. "Does Another Measure Agree?"), dropped when it is shown. */
  replaces?: string[];
};
export type ExplainerNotes = { id: string; verified: boolean; checkedAt: string; sections: ExplainerNote[] };

const DIR = path.join(process.cwd(), "data/editorial/explainers");

export function explainerNotes(id: string): ExplainerNote[] {
  const file = path.join(DIR, `${id}.json`);
  if (!existsSync(file)) return [];
  const notes = JSON.parse(readFileSync(file, "utf8")) as ExplainerNotes;
  return notes.verified ? notes.sections.filter((s) => s.sources?.length) : [];
}
