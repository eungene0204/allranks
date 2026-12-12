"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { QuestionMark, QuestionOption, QuestionTrailData } from "@/lib/question-graph";
import { pickQuestions } from "@/lib/question-pick";
import { currentPin, subscribePin } from "@/lib/pin";
import { track } from "@/lib/track";

/**
 * "Next questions" as a trail (src/lib/question-graph.ts): what the page has already shown, in one line, then up to three
 * questions that raises (the page's own question is never asked again). Choosing one answers it in place and opens the next three, so a reader can go from the Big Mac to income, to their
 * own country, to "the biggest bite out of income" without losing the way back. Every earlier step can be reopened. The first three
 * questions are server-rendered with links to the rankings that answer them, so the section works as plain links without script.
 */

// Same value as DEFAULT_READER in question-graph.ts, not imported: that module would pull the whole engine into the bundle.
const DEFAULT_READER = "KR";

/** Where the answer's countries sit in the full list: #1 at the left. The answer text carries the same ranks. */
function Strip({ marks, n }: { marks: QuestionMark[]; n: number }) {
  return (
    <div className="qt-strip" aria-hidden="true">
      <span className="qt-end">#1</span>
      <span className="qt-track">{marks.map((m, i) => (
        <span key={m.code} className={i === 0 ? "qt-dot is-focus" : "qt-dot"} style={{ left: `${((m.rank - 1) / Math.max(n - 1, 1)) * 100}%` }}><span>{m.flag}</span></span>
      ))}</span>
      <span className="qt-end">#{n}</span>
    </div>
  );
}

export default function QuestionTrail({ id, title, unit, data }: { id: string; title: string; unit: string; data: QuestionTrailData }) {
  const reader = useSyncExternalStore(subscribePin, currentPin, () => "") || DEFAULT_READER;
  const [trail, setTrail] = useState<QuestionOption[]>([]);
  const [loaded, setLoaded] = useState<Record<string, QuestionOption[] | "failed">>({});
  const head = useRef<HTMLParagraphElement & HTMLHeadingElement>(null);
  const moved = useRef(false);

  const state = trail.at(-1)?.next ?? data.start;
  const key = `${state.table}/${state.country}?with=${reader}`;
  // The server's first questions hold for every reader unless one of them compares with the default country.
  const initial = trail.length === 0 && (reader === DEFAULT_READER || !data.options.some((q) => q.kind === "compare"));
  const got = initial ? data.options : loaded[key];
  const offered = Array.isArray(got) ? pickQuestions(got, trail, data.told) : [];

  useEffect(() => {
    if (initial || got) return;
    const stop = new AbortController();
    fetch(`/api/questions/${key}`, { signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<QuestionOption[]>) : r.status === 404 ? [] : Promise.reject(new Error(String(r.status)))))
      .then((options) => setLoaded((x) => ({ ...x, [key]: options })))
      .catch(() => { if (!stop.signal.aborted) setLoaded((x) => ({ ...x, [key]: "failed" })); });
    return () => stop.abort();
  }, [initial, got, key]);

  // The new answer takes focus, so a keyboard or screen-reader user lands on it and the choices follow.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    head.current?.focus({ preventScroll: true });
    head.current?.closest("li")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [trail]);

  const ask = useCallback((q: QuestionOption) => {
    track("question_trail_step", { story_id: id, relation: q.kind, target: q.next.table, depth: trail.length + 1 });
    moved.current = true;
    setTrail((t) => [...t, q]);
  }, [id, trail.length]);
  const back = (depth: number) => { moved.current = true; setTrail((t) => t.slice(0, depth)); };

  /** The ranking(s) the answer was read from; a link there carries the question along (StoryArrival). */
  const sources = (q: QuestionOption) => q.sources.map((s, i) => (
    <span key={s.id}>{i > 0 && " · "}{s.id === id
      ? <a href="#explore">{s.title} ({s.period})</a>
      : <Link href={`/ranking/${s.id}`} prefetch={false} data-track="next_story" data-relation={q.kind}
          data-carry={JSON.stringify({ question: q.question, ...(q.next.country === data.mark.code ? { code: data.mark.code, name: data.mark.name, rank: data.mark.rank, n: data.n } : {}) })}>{s.title} ({s.period})</Link>}</span>
  ));

  return (
    <section id="next-questions" className="question-trail" aria-labelledby="next-questions-title">
      <h2 id="next-questions-title" className="next-questions-title">Next questions</h2>
      <p className="qt-intro">Here is what this page has shown so far. Pick what you want to know next, and it is answered here.</p>
      <ol className="qt-steps">
        <li className={trail.length ? "qt-step" : "qt-step is-current"}>
          <p ref={trail.length ? undefined : head} tabIndex={trail.length ? undefined : -1} className="qt-known"><span aria-hidden="true">{data.mark.flag} </span>{data.known}</p>
          <p className="qt-source">
            <a href="#explore">{title}</a> · Unit: {unit}
            {trail.length > 0 && <> · <button type="button" className="qt-back" onClick={() => back(0)} aria-label="Ask something else about this ranking">Ask something else</button></>}
          </p>
        </li>
        {trail.map((q, i) => {
          const current = i === trail.length - 1;
          return (
            <li key={`${i}:${q.key}`} className={current ? "qt-step is-current" : "qt-step"}>
              <h3 ref={current ? head : undefined} tabIndex={current ? -1 : undefined} className="qt-q">{q.question}</h3>
              <p className="qt-a">{q.answer}</p>
              {current && <>
                <Strip marks={q.marks} n={q.n} />
                {q.note && <p className="qt-note">{q.note}</p>}
              </>}
              <p className="qt-source">
                {q.kind === "derived" || q.sources.length > 1 ? "AllRanks calculation from " : "From "}{sources(q)}
                {current ? <> · Unit: {q.unit}</> : <> · <button type="button" className="qt-back" onClick={() => back(i + 1)} aria-label={`Ask something else after “${q.question}”`}>Ask something else</button></>}
              </p>
            </li>
          );
        })}
      </ol>
      {got === undefined && <p className="qt-status" role="status">Finding the next questions…</p>}
      {got === "failed" && <p className="qt-status" role="status">The next questions did not load. <button type="button" className="qt-back" onClick={() => setLoaded(({ [key]: _, ...rest }) => rest)}>Try again</button></p>}
      {Array.isArray(got) && offered.length === 0 && <p className="qt-status">You have asked everything this trail leads to. <button type="button" className="qt-back" onClick={() => back(0)}>Start again</button></p>}
      {offered.length > 0 && <ul className="qt-choices" aria-label="Questions to ask next">{offered.map((q) => (
        <li key={q.key} className="qt-choice">
          <button type="button" onClick={() => ask(q)}>
            <span className="next-question-tag">{q.tag}</span>
            <strong>{q.question}</strong>
          </button>
          <p className="qt-source">{sources(q)}</p>
        </li>
      ))}</ul>}
      {trail.length > 0 && <p className="qt-foot">{trail.length} {trail.length === 1 ? "question" : "questions"} from where you started. <button type="button" className="qt-back" onClick={() => back(0)}>Start over</button></p>}
    </section>
  );
}
