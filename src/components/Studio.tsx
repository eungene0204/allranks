"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type StudioRanking = {
  id: string; title: string; unit: string; entries: number; headline: string; subtitle: string;
  source: string; period: string; url: string; template: "bars" | "leader"; verified: boolean;
};

const FORMATS = [
  { id: "wide", label: "Wide 1200×630" },
  { id: "square", label: "Square 1:1" },
  { id: "portrait", label: "Portrait 4:5" },
  { id: "story", label: "Story 9:16" },
] as const;
const DEFAULT_ROWS: Record<string, number> = { wide: 6, square: 8, portrait: 11, story: 20 };

export default function Studio({ ranking: r, studioKey }: { ranking?: StudioRanking; studioKey: string }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ href: string; title: string; detail?: string }[]>([]);
  const [format, setFormat] = useState<string>("portrait");
  const [template, setTemplate] = useState(r?.template ?? "bars");
  const [rows, setRows] = useState<number | "">("");
  const [headline, setHeadline] = useState(r?.headline ?? "");
  const [subtitle, setSubtitle] = useState(r?.subtitle ?? "");
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search-suggestions?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
        .then((res) => res.json())
        .then((data: { suggestions: { href: string; title: string; detail?: string }[] }) => setResults(data.suggestions.filter((s) => s.href.startsWith("/ranking/"))))
        .catch(() => {});
    }, 150);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query]);

  const cardUrl = useMemo(() => (fmt: string, download = false) => {
    if (!r) return "";
    // The editor's default headline is the snapshot one (studio/page.tsx), so the preview must not switch to a change story.
    const p = new URLSearchParams({ format: fmt, template, story: "snapshot" });
    if (headline.trim() && headline !== r.headline) p.set("headline", headline.trim());
    if (subtitle.trim() && subtitle !== r.subtitle) p.set("sub", subtitle.trim());
    if (rows !== "") p.set("rows", String(rows));
    if (studioKey) p.set("key", studioKey);
    if (download) p.set("download", "1");
    return `/ranking/${encodeURIComponent(r.id)}/card?${p}`;
  }, [r, template, headline, subtitle, rows, studioKey]);

  // Debounce the preview so typing a headline does not render a PNG per keystroke.
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPreview(cardUrl(format)), 350);
    return () => clearTimeout(timer.current);
  }, [cardUrl, format]);

  const caption = r ? `${headline.trim() || r.headline}\n\nSource: ${r.source} (${r.period})\nFull ranking: ${r.url}` : "";

  async function copyCaption() {
    try { await navigator.clipboard.writeText(caption); setStatus("Caption copied."); }
    catch { setStatus("Copy failed — select the caption text manually."); }
  }

  function pick(href: string) {
    const id = href.replace(/^\/ranking\//, "");
    const p = new URLSearchParams({ id });
    if (studioKey) p.set("key", studioKey);
    router.push(`/studio?${p}`);
  }

  return <div className="studio">
    <section className="studio-panel" aria-label="Choose a ranking">
      <label htmlFor="studio-search">Ranking</label>
      <input id="studio-search" type="search" value={query} placeholder={r ? r.title : "Search rankings…"} onChange={(e) => setQuery(e.target.value)} />
      {results.length > 0 && <ul className="studio-results">
        {results.map((s) => <li key={s.href}><button type="button" onClick={() => { setQuery(""); setResults([]); pick(s.href); }}>{s.title}<small>{s.detail}</small></button></li>)}
      </ul>}
      {!r && <p className="muted">Search for a ranking to start.</p>}
      {r && <>
        {!r.verified && <p className="studio-warn">This ranking is not verified. Do not publish a graphic from it.</p>}
        <p className="muted">{r.entries} entries · {r.unit} · {r.period} · <a href={r.url.replace(/^https?:\/\/[^/]+/, "")} target="_blank" rel="noopener noreferrer">open page ↗</a></p>

        <label htmlFor="studio-headline">Headline <small>(one sentence, the finding, with a number)</small></label>
        <textarea id="studio-headline" rows={3} maxLength={160} value={headline} onChange={(e) => setHeadline(e.target.value)} />
        <button type="button" className="studio-link" onClick={() => setHeadline(r.headline)}>Reset to data headline</button>

        <label htmlFor="studio-sub">Subtitle</label>
        <input id="studio-sub" maxLength={160} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />

        <fieldset>
          <legend>Template</legend>
          <label><input type="radio" name="tpl" checked={template === "bars"} onChange={() => setTemplate("bars")} /> Ranked bars</label>
          <label><input type="radio" name="tpl" checked={template === "leader"} onChange={() => setTemplate("leader")} /> Leader + runners-up</label>
        </fieldset>

        <fieldset>
          <legend>Format</legend>
          {FORMATS.map((f) => <label key={f.id}><input type="radio" name="fmt" checked={format === f.id} onChange={() => setFormat(f.id)} /> {f.label}</label>)}
        </fieldset>

        <label htmlFor="studio-rows">Rows <small>(default {DEFAULT_ROWS[format]})</small></label>
        <input id="studio-rows" type="number" min={1} max={20} value={rows} placeholder={String(DEFAULT_ROWS[format])} onChange={(e) => setRows(e.target.value === "" ? "" : Math.max(1, Math.min(20, Number(e.target.value))))} />

        <div className="studio-actions">
          <span>Download:</span>
          {FORMATS.map((f) => <a key={f.id} href={cardUrl(f.id, true)} download>{f.label}</a>)}
        </div>

        <label htmlFor="studio-caption">Post caption</label>
        <textarea id="studio-caption" rows={5} readOnly value={caption} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={copyCaption}>Copy caption</button> <span className="muted" role="status">{status}</span>
      </>}
    </section>
    <section className="studio-preview" aria-label="Preview">
      {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG preview, not a static asset */}
      {preview && <img src={preview} alt={`Preview of the ${format} card`} />}
    </section>
  </div>;
}
