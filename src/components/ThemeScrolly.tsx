"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ThemeStep } from "@/lib/theme-scrolly";

/**
 * Theme scrollytelling (FR-155): the matrix stays in view (sticky) while each step scrolls past; the rows and columns a step
 * names stay bright and the rest dims. Steps are numbered chapters. Without JavaScript, or with reduced motion, it is the
 * matrix followed by the steps as a plain list (CSS in globals.css under "Theme scrollytelling").
 */
export default function ThemeScrolly({ steps, children }: { steps: ThemeStep[]; children: ReactNode }) {
  const chart = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [live, setLive] = useState(false);

  useEffect(() => {
    setLive(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
    }, { rootMargin: "-45% 0px -45% 0px" });
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const root = chart.current;
    if (!root) return;
    const step = live ? steps[active] : undefined;
    const rows = new Set(step?.rows ?? []), cols = new Set(step?.cols ?? []);
    root.querySelectorAll<HTMLElement>("[data-code]").forEach((tr) => tr.classList.toggle("scrolly-dim", rows.size > 0 && !rows.has(tr.dataset.code!)));
    root.querySelectorAll<HTMLElement>("[data-col]").forEach((cell) => cell.classList.toggle("scrolly-col", cols.has(cell.dataset.col!)));
    // Bring the step's first column into view inside the horizontally scrolling matrix (phones).
    const col = step?.cols[0] && root.querySelector<HTMLElement>(`th[data-col="${step.cols[0]}"]`);
    if (col) col.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [active, steps, live]);

  return <div className="scrolly theme-scrolly">
    <div className="scrolly-chart" ref={chart}>
      <p className="story-eyebrow" aria-live="polite">{active + 1} / {steps.length} · {steps[active]?.chapter}</p>
      {children}
    </div>
    <ol className="scrolly-steps">
      {steps.map((s, i) => <li key={s.chapter} data-step={i} ref={(el) => { stepRefs.current[i] = el; }} className={i === active ? "on" : undefined} aria-current={i === active ? "step" : undefined}>
        <span><b className="theme-step-chapter">{i + 1}. {s.chapter}</b> {s.text}</span>
      </li>)}
    </ol>
  </div>;
}
