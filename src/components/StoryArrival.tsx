"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { PinRow } from "@/lib/glance";
import { track } from "@/lib/track";

/**
 * The thread between two stories (Next questions → the next ranking). Clicking a next-question card (`a[data-carry]`) stores
 * where the reader came from in sessionStorage — the ranking, its question and the headline's country with its place there —
 * keyed by the target. The target page then opens with "Coming from …": the same country's place here, beside its place
 * there, and a way back. Nothing is put in the URL (the canonical page stays the only page; no tracking parameters), a
 * direct visitor sees nothing, and a reload keeps the note for the tab's session. Everything stored is checked before use:
 * ids are slugs, codes are ISO-2, text is rendered as text.
 */
type Carry = { from: string; title: string; question: string; code?: string; name?: string; rank?: number; n?: number; period?: string };
const KEY = (id: string) => `allranks:from:${id}`;
const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;
const CODE = /^[A-Z]{2}$/;

function read(id: string): Carry | undefined {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY(id)) ?? "null") as Partial<Carry> | null;
    if (!raw || typeof raw.from !== "string" || !SLUG.test(raw.from) || raw.from === id || typeof raw.title !== "string" || typeof raw.question !== "string") return;
    const ok = raw.code !== undefined && CODE.test(raw.code) && Number.isInteger(raw.rank) && Number.isInteger(raw.n);
    return { from: raw.from, title: raw.title.slice(0, 160), question: raw.question.slice(0, 200), period: typeof raw.period === "string" ? raw.period.slice(0, 20) : undefined,
      ...(ok ? { code: raw.code, name: typeof raw.name === "string" ? raw.name.slice(0, 80) : raw.code, rank: raw.rank, n: raw.n } : {}) };
  } catch { return; }
}

export default function StoryArrival({ id, title, period, rows, n }: { id: string; title: string; period: string; rows: PinRow[] | null; n: number }) {
  const [carry, setCarry] = useState<Carry>();

  useEffect(() => {
    const c = read(id);
    setCarry(c);
    if (c) track("second_story_start", { story_id: id, from_story: c.from });
    // Store the thread when the reader follows a next question from this page.
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[data-carry]") : null;
      if (!a) return;
      const to = a.getAttribute("href")?.match(/^\/ranking\/([a-z0-9-]+)$/)?.[1];
      if (!to) return;
      try {
        const extra = JSON.parse(a.dataset.carry || "{}") as Partial<Carry>;
        sessionStorage.setItem(KEY(to), JSON.stringify({ ...extra, from: id, title, period }));
      } catch {}
      track("next_question_click", { story_id: id, target: to, relation: a.dataset.relation });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [id, title, period]);

  if (!carry) return null;
  const here = carry.code ? rows?.find((r) => r.code === carry.code) : undefined;
  return (
    <aside className="story-arrival" aria-label={`Coming from ${carry.title}`}>
      <p className="story-arrival-kicker">Coming from {carry.title}</p>
      <p className="story-arrival-q">{carry.question}</p>
      {carry.code && carry.rank !== undefined && (
        <p className="story-arrival-fact">
          {here
            ? <>{carry.name} was <strong>#{carry.rank}</strong> of {carry.n} there{carry.period ? ` (${carry.period})` : ""}; here it is <strong>#{here.rank}</strong> of {n} ({period}). The two tables measure different things and may cover different countries.</>
            : <>{carry.name} was <strong>#{carry.rank}</strong> of {carry.n} there; it is not listed in this ranking.</>}
        </p>
      )}
      <p className="story-arrival-actions">
        <Link href={`/ranking/${carry.from}`} prefetch={false}>← Back to {carry.title}</Link>
        <button type="button" className="pin-clear" onClick={() => { try { sessionStorage.removeItem(KEY(id)); } catch {} setCarry(undefined); }}>Dismiss</button>
      </p>
    </aside>
  );
}
