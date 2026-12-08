"use client";

import { useEffect, useRef, useState } from "react";
import { SITE_URL } from "@/lib/site";

const FORMATS = [
  { id: "wide", label: "Wide", hint: "1200×630 · links, LinkedIn" },
  { id: "square", label: "Square", hint: "1:1 · X, Threads" },
  { id: "portrait", label: "Portrait", hint: "4:5 · Instagram, Reddit" },
  { id: "story", label: "Story", hint: "9:16 · Stories, Shorts" },
] as const;

/** Share bar under the hero chart: copy link, download branded cards, copy an embed snippet with a credit link. */
export default function RankingShare({ id, title, rows, summary, citation }: { id: string; title: string; rows: number; summary?: string; citation?: string }) {
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [fallback, setFallback] = useState("");
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const path = `/ranking/${encodeURIComponent(id)}`;
  const url = `${SITE_URL}${path}`;
  const height = 150 + Math.min(rows, 10) * 36;
  const embed = `<iframe src="${SITE_URL}/embed${path}" title="${title.replace(/"/g, "&quot;")} – AllRanks" width="100%" height="${height}" style="border:0;max-width:720px" loading="lazy"></iframe>\n<p style="font-size:13px">Chart: <a href="${url}">${title.replace(/</g, "&lt;")}</a> · AllRanks</p>`;

  useEffect(() => () => clearTimeout(timeout.current), []);

  async function copy(text: string, done: string) {
    clearTimeout(timeout.current);
    try {
      await navigator.clipboard.writeText(text);
      setStatus(done);
      setFallback("");
    } catch {
      setStatus("Copy failed — select the text and copy it manually.");
      if (text === embed) setOpen(true);
      else setFallback(text);
    }
    timeout.current = setTimeout(() => setStatus(""), 3000);
  }

  return <div className="ranking-share" aria-label="Share this ranking">
    <div className="ranking-share-row">
      <button type="button" onClick={() => copy(url, "Link copied.")}>Copy link</button>
      {summary && <button type="button" title="Headline, top 5, period, source and link as plain text" onClick={() => copy(summary, "Summary copied.")}>Copy summary</button>}
      {citation && <button type="button" title="Dataset citation with today’s access date" onClick={() => copy(`${citation} (accessed ${new Date().toISOString().slice(0, 10)})`, "Citation copied.")}>Cite</button>}
      <button type="button" aria-expanded={open} aria-controls="embed-code" onClick={() => setOpen((v) => !v)}>&lt;/&gt; Embed</button>
      <span className="ranking-share-label">Download image:</span>
      {FORMATS.map((f) => <a key={f.id} href={`${path}/card?format=${f.id}&download=1`} download={`allranks-${id}-${f.id}.png`} title={f.hint}>{f.label}</a>)}
      <span className="muted" role="status">{status}</span>
    </div>
    {fallback && <textarea className="ranking-share-fallback" aria-label="Text to copy" readOnly rows={6} value={fallback} onFocus={(e) => e.currentTarget.select()} />}
    {open && <div className="ranking-embed" id="embed-code">
      <label htmlFor="embed-snippet">Paste this into your article or blog. The chart updates with the data; please keep the credit link.</label>
      <textarea id="embed-snippet" readOnly rows={4} value={embed} onFocus={(e) => e.currentTarget.select()} />
      <div className="ranking-share-row">
        <button type="button" onClick={() => copy(embed, "Embed code copied.")}>Copy embed code</button>
        <a href={`/embed${path}`} target="_blank" rel="noopener noreferrer">Preview ↗</a>
      </div>
    </div>}
  </div>;
}
