"use client";

import { useEffect, useRef, useState } from "react";
import { SITE_URL } from "@/lib/site";

const FORMATS = [
  { id: "wide", label: "Wide", hint: "1200×630 · links, LinkedIn" },
  { id: "square", label: "Square", hint: "1:1 · X, Threads" },
  { id: "portrait", label: "Portrait", hint: "4:5 · Instagram, Reddit" },
  { id: "story", label: "Story", hint: "9:16 · Stories, Shorts" },
] as const;


/** Share bar in the ranking page's opening screen (under the chart): open the infographic poster, post on X with the card attached, copy link, download branded cards and the portrait
 *  infographic poster (`poster`; `widePoster` is shared on X, both from anyPosterUrl), copy an embed snippet with a credit link. */
export default function RankingShare({ id, title, rows, summary, citation, postText, poster, widePoster, posterAlt }: { id: string; title: string; rows: number; summary?: string; citation?: string; postText?: string; poster?: string; widePoster?: string; posterAlt?: string }) {
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [infographic, setInfographic] = useState(false);
  const [fallback, setFallback] = useState("");
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const path = `/ranking/${encodeURIComponent(id)}`;
  const url = `${SITE_URL}${path}`;
  // The link posted to X carries the poster's version: X caches a URL's preview card for days, so a new poster (or
  // new data) gets a new URL and X reads the current og:image, the poster. The page's canonical stays the plain path.
  const posterVersion = widePoster ? new URL(widePoster, SITE_URL).searchParams.get("v") : null;
  const postUrl = posterVersion ? `${url}?p=${posterVersion}` : url;
  const height = 150 + Math.min(rows, 10) * 36;
  const embed = `<iframe src="${SITE_URL}/embed${path}" title="${title.replace(/"/g, "&quot;")} – AllRanks" width="100%" height="${height}" style="border:0;max-width:720px" loading="lazy"></iframe>\n<p style="font-size:13px">Chart: <a href="${url}">${title.replace(/</g, "&lt;")}</a> · AllRanks</p>`;

  const image = useRef<Promise<Blob> | undefined>(undefined);
  // Fetch the image once and reuse it, so the share sheet / clipboard call stays inside the click's user activation.
  // The X post carries the infographic poster (the chart itself); the portrait share card is the fallback.
  const loadImage = () => (image.current ??= fetch(widePoster ?? `${path}/card?format=portrait`).then((res) => {
    if (!res.ok || res.headers.get("content-type") !== "image/png") throw new Error(`Poster image unavailable (${res.status})`);
    return res.blob();
  }).catch((e) => { image.current = undefined; throw e; }));

  useEffect(() => () => clearTimeout(timeout.current), []);

  function flash(text: string, ms = 3000) {
    clearTimeout(timeout.current);
    setStatus(text);
    timeout.current = setTimeout(() => setStatus(""), ms);
  }

  /** X's own share button opens the intent in a small popup window; in a full tab, x.com draws its page composer
   *  and a modal composer on top of it (two post boxes). One named window is reused, so repeat clicks never stack. */
  function openX(intent: string) {
    const w = 600, h = 720;
    const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2), top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
    const win = window.open(intent, "allranks-x-post", `popup,width=${w},height=${h},left=${left},top=${top}`);
    if (win) { win.opener = null; win.focus(); }
    return win;
  }

  const posting = useRef(false);
  async function postOnX() {
    if (posting.current) return; // a double click must not open a second composer
    posting.current = true;
    try { await openComposer(); } finally { setTimeout(() => { posting.current = false; }, 1500); }
  }

  /** X web intents cannot attach images. Phones: share sheet with the PNG, text and link (pick X).
   *  Desktop: copy the PNG to the clipboard, then open the X composer with the text and link; paste the image there. */
  async function openComposer() {
    const text = postText ?? title;
    const intent = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(postUrl)}`;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (touch && typeof navigator.canShare === "function") {
      try {
        const file = new File([await loadImage()], `allranks-${id}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], text: `${text}\n${postUrl}` });
          return;
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": loadImage() })]);
    } catch {
      flash("Couldn’t copy the image — use Download image › Poster, then attach it in X.", 8000);
      openX(intent);
      return;
    }
    const win = openX(intent);
    flash(win ? "Image copied — paste it into the post (⌘V / Ctrl+V)." : "Image copied — allow pop-ups for this site, then press Post on X again.", 10000);
  }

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
      {poster && widePoster && <button type="button" className="ranking-share-main" aria-expanded={infographic} aria-controls="share-infographic" onClick={() => setInfographic((v) => !v)}>Share this infographic</button>}
      <button type="button" title="Opens X with the text and link; the infographic poster is attached (phones) or copied to paste (desktop)"
        onPointerEnter={() => void loadImage().catch(() => {})} onFocus={() => void loadImage().catch(() => {})} onClick={postOnX}>Post on X</button>
      <button type="button" onClick={() => copy(url, "Link copied.")}>Copy link</button>
      {summary && <button type="button" title="Headline, top 5, period, source and link as plain text" onClick={() => copy(summary, "Summary copied.")}>Copy summary</button>}
      {citation && <button type="button" title="Dataset citation with today’s access date" onClick={() => copy(`${citation} (accessed ${new Date().toISOString().slice(0, 10)})`, "Citation copied.")}>Cite</button>}
      <button type="button" aria-expanded={open} aria-controls="embed-code" onClick={() => setOpen((v) => !v)}>&lt;/&gt; Embed</button>
      <span className="ranking-share-label">Download image:</span>
      {FORMATS.map((f) => <a key={f.id} href={`${path}/card?format=${f.id}&download=1`} rel="nofollow" download={`allranks-${id}-${f.id}.png`} title={f.hint}>{f.label}</a>)}
      {poster && <a href={`${poster}&download=1`} rel="nofollow" download={`allranks-${id}-poster.png`} title="Infographic poster · 1080×1350 (4:5) · Instagram, X, Threads">Poster</a>}
      <span className="muted" role="status">{status}</span>
    </div>
    {/* The designed poster carries the conclusion as its own headline; it loads only when asked for. */}
    {infographic && poster && widePoster && <figure className="ranking-poster" id="share-infographic">
      <a href={widePoster} target="_blank" rel="noopener noreferrer" title="Open the full-size infographic">
        <picture>
          <source media="(max-width: 640px)" srcSet={poster} width={1080} height={1350} />
          <img src={widePoster} width={1200} height={720} alt={posterAlt ?? `Infographic: ${title}`} decoding="async" />
        </picture>
      </a>
      <figcaption className="ranking-share-row">
        <button type="button" onClick={postOnX}>Post on X</button>
        <a href={`${widePoster}&download=1`} rel="nofollow" download={`allranks-${id}-infographic.png`} title="1200×720">Download landscape</a>
        <a href={`${poster}&download=1`} rel="nofollow" download={`allranks-${id}-poster.png`} title="1080×1350 (4:5)">Download portrait</a>
      </figcaption>
    </figure>}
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
