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
 * "Key Takeaways" under the hero chart, then the explainer: an intro (`summary`, with the source link) and one section per
 * question (src/lib/explainer.ts), with reviewed context notes carrying their own sources.
 */
export function KeyTakeaways({ points, summary, sections }: { points: string[]; summary: ReactNode; sections: ExplainerSection[] }) {
  return <section className="key-takeaways" aria-labelledby="takeaways-title">
    <div className="takeaways-box">
      <h2 id="takeaways-title">Key Takeaways</h2>
      <ul className="takeaways-points">{points.map((s) => <li key={s}>{s}</li>)}</ul>
    </div>
    <div className="takeaways-body ranking-explainer">
      {summary}
      {sections.map((s) => <section key={s.heading}>
        <h2>{s.heading}</h2>
        {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
        {s.sources && s.sources.length > 0 && <p className="explainer-sources">Source{s.sources.length > 1 ? "s" : ""}: {s.sources.map((src, i) => <span key={src.url}>{i > 0 && " · "}<a href={src.url} target="_blank" rel="noopener noreferrer">{src.title}</a></span>)}</p>}
      </section>)}
    </div>
  </section>;
}

/** Next questions: the questions the findings leave open, each a link to the ranking that answers it. */
export function StoryResolution({ next }: { next: NarrativeEdge[] }) {
  if (!next.length) return null;
  return <section className="story-resolution" aria-labelledby="resolution-title">
    <h2 id="resolution-title" className="next-questions-title">Next questions</h2>
    <ul className="next-questions">{next.map((e) => <li key={e.to.id}>
      <Link href={`/ranking/${e.to.id}`} prefetch={false} data-track="next_story" data-relation={e.type}>
        <span className="next-question-tag">{NARRATIVE_LABEL[e.type]}</span>
        <strong>{e.question}</strong>
        <span className="next-question-target">{e.to.title} · {e.to.asOf ?? e.to.year} →</span>
        <span className="next-question-why">{e.reason}</span>
      </Link>
    </li>)}</ul>
  </section>;
}
