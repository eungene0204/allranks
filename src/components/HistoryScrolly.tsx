"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FigureMark } from "@/components/FigureMark";

/** `ask`: the reader's likely reaction, the question the next step answers. `body`: a figure
 * between the text and `ask`. `extra`: links under both. */
export type ScrollyStep = { text: string; focus: string[]; tone?: Record<string, "up" | "down">; figure?: { value: string; caption: string; label: string }; ask?: string; body?: ReactNode; extra?: ReactNode };

/**
 * Scrollytelling for a change-over-time chart (requirement 13), used only when there are at least two findings to step through.
 * The chart stays in view (sticky) while each finding scrolls past; the lines that finding is about take the accent.
 * Without JavaScript, or with reduced motion, it degrades to the chart (first finding highlighted) followed by a plain list.
 */
export default function HistoryScrolly({ steps, children, className }: { steps: ScrollyStep[]; children: ReactNode; className?: string }) {
  const chart = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    // Marks the chart as driven by the steps: CSS may then hide what a step has not reached yet (without script, all shows).
    chart.current?.setAttribute("data-live", "");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
    }, { rootMargin: "-45% 0px -45% 0px" });
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const focus = new Set(steps[active]?.focus ?? []);
    const tone = steps[active]?.tone ?? {};
    chart.current?.querySelectorAll<SVGGElement>("[data-name]").forEach((g) => {
      const name = g.dataset.name!;
      g.classList.toggle("hl", focus.has(name));
      g.classList.toggle("up", tone[name] === "up");
      g.classList.toggle("down", tone[name] === "down");
    });
  }, [active, steps]);

  return <div className={className ? `scrolly ${className}` : "scrolly"}>
    <div className="scrolly-chart" ref={chart}>{children}</div>
    <ol className="scrolly-steps">
      {/* The first step's sentence is the section's <h2>; its step keeps the figure only, so the text is not printed twice. */}
      {steps.map((s, i) => <li key={i} data-step={i} ref={(el) => { stepRefs.current[i] = el; }} className={i === active ? "on" : undefined} aria-current={i === active ? "step" : undefined}>
        {s.figure && <FigureMark className="story-figure" figure={s.figure} />}
        {s.ask || s.body || s.extra ? <div className="scrolly-step-body">
          {s.text && <span>{s.text}{/[.?!]$/.test(s.text) ? "" : "."}</span>}
          {s.body}
          {s.ask && <p className="scrolly-ask">{s.ask}</p>}
          {s.extra}
        </div> : s.text && <span>{s.text}.</span>}
      </li>)}
    </ol>
  </div>;
}
