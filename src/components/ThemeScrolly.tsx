"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ThemeStep } from "@/lib/theme-scrolly";
import { track } from "@/lib/track";

/**
 * Theme scrollytelling (FR-155). Wide screens: the matrix stays in view (sticky) while each step scrolls past; the rows and
 * columns a step names stay bright, the rest dims, and the matrix scrolls itself (never the page) so the highlighted cells
 * are in view. Phones: no sticky matrix — each step carries its own cells (`cells`, server-rendered), and the full matrix is
 * one tap away in its own scroll box. Without JavaScript, or with reduced motion, it is the steps as a plain list.
 */
export default function ThemeScrolly({ id, steps, cells, children }: { id: string; steps: ThemeStep[]; cells: ReactNode[]; children: ReactNode }) {
  const chart = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setLive(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    // The step nearest the reading line (the middle band of the viewport) is active. Several steps can cross the band in one
    // fast scroll; the last one reported wins, which is the one the reader stopped on. Works backwards the same way.
    const seen = new Set<number>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) {
        const i = Number((e.target as HTMLElement).dataset.step);
        setActive(i);
        if (!seen.has(i)) { seen.add(i); track("story_step_view", { story_id: id, story_type: "theme", step_id: steps[i]?.chapter ?? String(i), step_index: i + 1, total_steps: steps.length }); }
      }
    }, { rootMargin: "-45% 0px -45% 0px" });
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => { io.disconnect(); mq.removeEventListener("change", sync); };
  }, [id, steps]);

  useEffect(() => {
    const root = chart.current;
    if (!root) return;
    const step = live ? steps[active] : undefined;
    const rows = new Set(step?.rows ?? []), cols = new Set(step?.cols ?? []);
    root.querySelectorAll<HTMLElement>("[data-code]").forEach((tr) => tr.classList.toggle("scrolly-dim", rows.size > 0 && !rows.has(tr.dataset.code!)));
    root.querySelectorAll<HTMLElement>("[data-col]").forEach((cell) => cell.classList.toggle("scrolly-col", cols.has(cell.dataset.col!)));
    // Keep the highlighted cells inside the matrix's own scroll box: scroll that box only, never the page (scrollIntoView
    // would move the window too and fight the reader's scrolling).
    const box = root.querySelector<HTMLElement>(".matrix-scroll");
    const target = (step?.rows[0] && step.cols[0] && root.querySelector<HTMLElement>(`tr[data-code="${step.rows[0]}"] td[data-col="${step.cols[0]}"]`))
      || (step?.cols[0] && root.querySelector<HTMLElement>(`th[data-col="${step.cols[0]}"]`));
    if (box && target) {
      const b = box.getBoundingClientRect(), t = target.getBoundingClientRect();
      const sticky = box.querySelector<HTMLElement>("th[scope=row]")?.offsetWidth ?? 0;
      const head = box.querySelector<HTMLElement>("thead")?.offsetHeight ?? 0;
      let left = box.scrollLeft, top = box.scrollTop;
      if (t.left < b.left + sticky || t.right > b.right) left += t.left - (b.left + sticky + (b.width - sticky - t.width) / 2);
      if (t.top < b.top + head || t.bottom > b.bottom) top += t.top - (b.top + head + 8);
      box.scrollTo({ left, top, behavior: live ? "smooth" : "auto" });
    }
  }, [active, steps, live]);

  return <div className="scrolly theme-scrolly">
    <div className="scrolly-chart" ref={chart}>
      <p className="story-eyebrow" aria-live="polite">Step {active + 1} of {steps.length} · {steps[active]?.title}</p>
      {children}
    </div>
    <ol className="scrolly-steps">
      {steps.map((s, i) => <li key={s.chapter} data-step={i} ref={(el) => { stepRefs.current[i] = el; }} className={i === active ? "on" : undefined} aria-current={i === active ? "step" : undefined}>
        <div>
          <p className="theme-step-count">Step {String(i + 1).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}</p>
          <h3 className="theme-step-title">{s.title}.</h3>
          {cells[i]}
          <p className="theme-step-text">{s.text}</p>
        </div>
      </li>)}
    </ol>
  </div>;
}
