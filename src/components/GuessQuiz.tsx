"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { GuessQuiz as Quiz } from "@/lib/guess-quiz";

/**
 * "Guess first": pick one of four countries, then reveal every option's real place and value (src/lib/guess-quiz.ts).
 * The server renders one quiz so the section is never empty; on load the browser swaps in a random one from every eligible
 * ranking (`/api/guess-quiz`), and "Next question" draws another. `exclude`: rankings the page already answers.
 */
export default function GuessQuiz({ quiz: initial, exclude }: { quiz: Quiz; exclude: string[] }) {
  const name = useId();
  const [quiz, setQuiz] = useState(initial);
  const [pick, setPick] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const played = useRef<string[]>([]);
  const touched = useRef(false);

  const draw = useCallback(async (auto: boolean) => {
    setLoading(true);
    try {
      const skip = [...exclude, ...played.current.slice(-20)].join(",");
      const res = await fetch(`/api/guess-quiz?exclude=${encodeURIComponent(skip)}`, { cache: "no-store" });
      if (!res.ok) return;
      const next: Quiz = await res.json();
      // The first draw replaces the server's quiz only if the reader has not started answering it.
      if (auto && touched.current) return;
      played.current.push(next.rankingId);
      setQuiz(next); setPick(null); setRevealed(false);
    } catch { /* keep the current quiz */ } finally { setLoading(false); }
  }, [exclude]);

  useEffect(() => { played.current.push(initial.rankingId); void draw(true); }, [initial.rankingId, draw]);

  const answer = quiz.options.find((o) => o.correct)!;
  const picked = quiz.options.find((o) => o.country === pick);
  return (
    <section id="guess-first" className={`guess-quiz${loading ? " is-loading" : ""}`} aria-labelledby={`${name}-q`} aria-busy={loading}>
      <p className="eyebrow">Guess first</p>
      <h2 id={`${name}-q`} className="gq-q">{quiz.question}</h2>
      {quiz.hint && <p className="gq-hint">{quiz.hint} · {quiz.period}</p>}
      <fieldset className="gq-options" disabled={revealed}>
        <legend className="visually-hidden">Your guess</legend>
        {quiz.options.map((o) => {
          const state = !revealed ? "" : o.correct ? " is-answer" : o.country === pick ? " is-miss" : "";
          return (
            <label key={o.country} className={`gq-option${o.country === pick ? " is-picked" : ""}${state}`}>
              <input type="radio" name={name} value={o.country} checked={o.country === pick} onChange={() => { touched.current = true; setPick(o.country); }} />
              <span className="gq-name"><span aria-hidden="true">{o.flag}</span> {o.name}</span>
              {revealed && <span className="gq-result">
                {o.country === pick && <span className="gq-yours">Your pick</span>}
                <span className="gq-rank num">#{o.rank}</span>
                <span className="gq-value num">{o.value}</span>
              </span>}
            </label>
          );
        })}
      </fieldset>
      {!revealed
        ? <button type="button" className="btn btn-primary gq-reveal" disabled={!pick} onClick={() => setRevealed(true)}>
            {pick ? "Reveal the answer →" : "Pick a country to reveal the answer"}
          </button>
        : <div className="gq-answer" aria-live="polite">
            <p className="gq-verdict">
              <strong>{picked?.correct ? "Right." : "Not quite."}</strong>{" "}
              {answer.flag} {answer.name} is #1 of {quiz.n} at {answer.value}
              {picked && !picked.correct && <>; {picked.name} is #{picked.rank}</>}.
            </p>
            <p className="gq-links">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void draw(false)} disabled={loading}>Next question →</button>
              <Link href={`/ranking/${quiz.rankingId}#next-questions`}>What does that make you ask?</Link>
              <Link href={`/ranking/${quiz.rankingId}`}>See all {quiz.n} in {quiz.rankingTitle} ({quiz.period})</Link>
            </p>
          </div>}
    </section>
  );
}
