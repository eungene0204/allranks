import Link from "next/link";
import type { ReactNode } from "react";
import type { ExplainerSection } from "@/lib/explainer";
import { NARRATIVE_LABEL, type NarrativeEdge } from "@/lib/narrative-graph";

// Narrative pieces of the ranking page (src/lib/narrative.ts decides what each says, and whether it appears at all).

/** One line between two sections: why the next one follows from what the previous one showed. */
export function Bridge({ text }: { text?: string }) {
  if (!text) return null;
  return <p className="story-bridge">{text}</p>;
}

/**
 * "Key Takeaways" under the hero chart, then the intro (`summary`, with the source link). The analyses follow as story beats
 * (StoryBeat below), in the order src/lib/story-plan.ts chose for this ranking.
 */
export function KeyTakeaways({ points, summary }: { points: string[]; summary: ReactNode }) {
  return <section className="key-takeaways" aria-labelledby="takeaways-title">
    <div className="takeaways-box">
      <h2 id="takeaways-title">Key Takeaways</h2>
      <ul className="takeaways-points">{points.map((s) => <li key={s}>{s}</li>)}</ul>
    </div>
    <div className="takeaways-body ranking-explainer">{summary}</div>
  </section>;
}

/** A paragraph without the sentences Key Takeaways already printed. */
const withoutShown = (p: string, shown: string[]) =>
  shown.reduce((t, s) => t.replace(s.endsWith(".") ? s : `${s}.`, ""), p).replace(/\s{2,}/g, " ").trim();

/** One explainer section (computed, or a reviewed note with its sources). `exclude`: Key Takeaways sentences, not repeated
 *  here; a computed section left with nothing new is not shown (its finding is already at the top of the page). */
export function ExplainerBlock({ section: s, exclude = [] }: { section: ExplainerSection; exclude?: string[] }) {
  const paragraphs = s.sources?.length ? s.paragraphs : s.paragraphs.map((p) => withoutShown(p, exclude)).filter(Boolean);
  // Only a closing caveat left ("Population is only a yardstick…", "Positions are recounted…"): the finding was the takeaway.
  if (!paragraphs.length || (paragraphs.length < s.paragraphs.length && paragraphs.every((p) => /^(?:Population is only|Positions are recounted|It is an association)/.test(p)))) return null;
  return <section className="takeaways-body explainer-beat">
    <h2>{s.heading}</h2>
    {paragraphs.map((p) => <p key={p}>{p}</p>)}
    {s.sources && s.sources.length > 0 && <p className="explainer-sources">Source{s.sources.length > 1 ? "s" : ""}: {s.sources.map((src, i) => <span key={src.url}>{i > 0 && " · "}<a href={src.url} target="_blank" rel="noopener noreferrer">{src.title}</a></span>)}</p>}
  </section>;
}

/** A small label naming the beat's part in the argument ("The twist"); shown only where the turn needs signalling. */
export function StoryStage({ children }: { children: ReactNode }) {
  return <p className="story-stage">{children}</p>;
}

/** Analyses that did not make the story: folded, still on the page for readers (and search engines) who want them. */
export function StoryMore({ count, children }: { count: number; children: ReactNode }) {
  if (!count) return null;
  return <details className="story-more">
    <summary>More from the numbers <span>{count} more {count === 1 ? "analysis" : "analyses"}</span></summary>
    {children}
  </details>;
}

/** Next questions: the questions the findings leave open, each a link to the ranking that answers it. */
/** `carry`: the headline's country and its place here, stored on click so the next page can pick up the thread (StoryArrival). */
export function StoryResolution({ next, carry }: { next: NarrativeEdge[]; carry?: { code: string; name: string; rank: number; n: number } }) {
  if (!next.length) return null;
  return <section id="next-questions" className="story-resolution" aria-labelledby="resolution-title">
    <h2 id="resolution-title" className="next-questions-title">Next questions</h2>
    <ul className="next-questions">{next.map((e) => <li key={e.to.id}>
      <Link href={`/ranking/${e.to.id}`} prefetch={false} data-track="next_story" data-relation={e.type} data-carry={JSON.stringify({ question: e.question, ...carry })}>
        <span className="next-question-tag">{NARRATIVE_LABEL[e.type]}</span>
        <strong>{e.question}</strong>
        <span className="next-question-target">{e.to.title} · {e.to.asOf ?? e.to.year} →</span>
        <span className="next-question-why">{e.reason}</span>
      </Link>
    </li>)}</ul>
  </section>;
}
