"use client";

import { useEffect } from "react";

// Reading metrics for story pages, sent as Google Analytics events (nothing is sent when GA is not loaded):
//   scroll_depth {percent: 25|50|75|100}  ·  story_complete (the end-of-story marker came into view)
//   engaged_time {seconds} on leave (counts only while the tab is visible and the reader was active in the last 30 s)
//   next_story_click / related_ranking_click (links with data-track)  ·  chart_interaction (first pointer or key in a chart)
//   rankings_viewed {count} — story pages opened in this browser session.
//   comparison_view (the "Same countries in other rankings" section came into view) · comparison_click {position, score,
//   semantic, novelty, statistical, comparability, visual}: the data for tuning COMPARISON_WEIGHTS (src/lib/comparison-score.ts).
// No personal data: the page path is GA's own, and the counters live in sessionStorage.

const send = (name: string, params: Record<string, unknown> = {}) => window.gtag?.("event", name, { page_type: "story", ...params });
const TRACK: Record<string, string> = { next_story: "next_story_click", related_ranking: "related_ranking_click", comparison: "comparison_click" };

export default function StoryMetrics({ kind, id }: { kind: "ranking" | "theme"; id: string }) {
  useEffect(() => {
    const base = { story_kind: kind, story_id: id };
    try {
      const n = Number(sessionStorage.getItem("allranks:viewed") ?? 0) + 1;
      sessionStorage.setItem("allranks:viewed", String(n));
      send("rankings_viewed", { ...base, count: n });
    } catch {}

    const marks = new Set<number>();
    const onScroll = () => {
      const doc = document.documentElement;
      const pct = (window.scrollY + window.innerHeight) / Math.max(doc.scrollHeight, 1) * 100;
      for (const m of [25, 50, 75, 100]) if (pct >= m - 1 && !marks.has(m)) { marks.add(m); send("scroll_depth", { ...base, percent: m }); }
    };

    let done = false;
    const end = document.querySelector("[data-story-end]");
    const io = end && new IntersectionObserver((entries) => {
      if (done || !entries.some((x) => x.isIntersecting)) return;
      done = true;
      send("story_complete", base);
      io?.disconnect();
    });
    if (end && io) io.observe(end);
    const comparisons = document.querySelector(".ranking-correlations");
    const seen = comparisons && new IntersectionObserver((entries) => {
      if (!entries.some((x) => x.isIntersecting)) return;
      send("comparison_view", { ...base, shown: comparisons.querySelectorAll("[data-track=comparison]").length });
      seen?.disconnect();
    });
    if (comparisons && seen) seen.observe(comparisons);

    let engaged = 0, lastActive = Date.now(), reported = false;
    const active = () => { lastActive = Date.now(); };
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastActive < 30_000) engaged++;
    }, 1000);
    const report = () => {
      if (reported || engaged < 1) return;
      reported = true;
      send("engaged_time", { ...base, seconds: engaged, transport_type: "beacon" });
    };
    const onHide = () => { if (document.visibilityState === "hidden") report(); };

    let interacted = false;
    const onChart = (e: Event) => {
      if (interacted || !(e.target instanceof Element) || !e.target.closest(".ranking-hero, [data-chart], .ranking-history, .divergence-card, .theme-matrix, .theme-relations")) return;
      interacted = true;
      send("chart_interaction", { ...base, input: e.type });
    };
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-track]") : null;
      const name = a && TRACK[a.dataset.track ?? ""];
      // Comparison cards carry their position and the five criteria they were ranked by (data-c-*), so clicks can tune weights.
      const criteria = a ? Object.fromEntries(Object.entries(a.dataset).filter(([k]) => k.startsWith("c") && k.length > 1 && /^c[A-Z]/.test(k)).map(([k, v]) => [k.slice(1).toLowerCase(), Number(v)])) : {};
      if (name) send(name, { ...base, target: a.getAttribute("href"), relation: a.dataset.relation, ...(a.dataset.position ? { position: Number(a.dataset.position), score: Number(a.dataset.score) } : {}), ...criteria });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    for (const t of ["pointerdown", "keydown", "scroll"]) window.addEventListener(t, active, { passive: true });
    document.addEventListener("pointerdown", onChart, true);
    document.addEventListener("keydown", onChart, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", report);
    onScroll();
    return () => {
      report();
      window.clearInterval(tick);
      io?.disconnect();
      seen?.disconnect();
      window.removeEventListener("scroll", onScroll);
      for (const t of ["pointerdown", "keydown", "scroll"]) window.removeEventListener(t, active);
      document.removeEventListener("pointerdown", onChart, true);
      document.removeEventListener("keydown", onChart, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", report);
    };
  }, [kind, id]);
  return null;
}
