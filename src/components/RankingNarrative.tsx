import Link from "next/link";
import { NARRATIVE_LABEL, type NarrativeEdge } from "@/lib/narrative-graph";

// Narrative pieces of the ranking page (src/lib/narrative.ts decides what each says, and whether it appears at all).

/** One line between two sections: why the next one follows from what the previous one showed. */
export function Bridge({ text }: { text?: string }) {
  if (!text) return null;
  return <p className="story-bridge">{text}</p>;
}

/** Resolution and Next question: the findings in two or three sentences, then the questions they leave open. */
export function StoryResolution({ resolution, next }: { resolution: string[] | null; next: NarrativeEdge[] }) {
  if (!resolution && !next.length) return null;
  return <section className="story-resolution" aria-labelledby="resolution-title">
    {resolution && <>
      <h2 id="resolution-title">The short version</h2>
      <ol className="resolution-points">{resolution.map((s) => <li key={s}>{s}</li>)}</ol>
    </>}
    {next.length > 0 && <>
      <h3 id={resolution ? undefined : "resolution-title"} className="next-questions-title">Next questions</h3>
      <ul className="next-questions">{next.map((e) => <li key={e.to.id}>
        <Link href={`/ranking/${e.to.id}`} prefetch={false} data-track="next_story" data-relation={e.type}>
          <span className="next-question-tag">{NARRATIVE_LABEL[e.type]}</span>
          <strong>{e.question}</strong>
          <span className="next-question-target">{e.to.title} · {e.to.asOf ?? e.to.year} →</span>
          <span className="next-question-why">{e.reason}</span>
        </Link>
      </li>)}</ul>
    </>}
  </section>;
}
