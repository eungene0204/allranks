import "server-only";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { DARK, lookSpec, posterSpec, type Look, type Spec } from "./poster-spec";
import { artKind, PosterArt, TITLE_FONT, type ArtKind } from "./poster-art";
import { Backdrop, BumpArt, callout, posterBump } from "./poster-feature";
import { rankingLeadStory } from "./lead-story";
import { rankingTakeaways, storyPeriod } from "./story";
import { SITE_URL } from "./site";
import type { Ranking } from "./types";

// Editorial infographic posters that work as the chart itself (ranking cards and the image attached to X posts):
// a two-tone display title, the headline, and a main graphic chosen by the nature of the data (poster-art.tsx), with three small
// 3D topic objects from Microsoft Fluent Emoji (MIT, assets/poster-art/). Every number comes from storyBars(), as on
// the page table. Design rules: .claude/skills/poster-generator.

export const POSTER_W = 1200;
export const POSTER_H = 720;
/** Link-preview height (X and Open Graph large cards are 1.91:1), so nothing is cropped from the top or the source line. */
export const OG_H = 630;

const artCache = new Map<string, string>();
export function artUrl(name: string) {
  let url = artCache.get(name);
  if (!url) artCache.set(name, (url = `data:image/png;base64,${readFileSync(path.join(process.cwd(), "assets/poster-art", `${name}.png`)).toString("base64")}`));
  return url;
}

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 600 | 800; style: "normal" }[]> | undefined;
export const loadFonts = () => (fonts ??= Promise.all(([
  ["Inter", "Inter-Regular.ttf", 400], ["Inter", "Inter-SemiBold.ttf", 600], ["Inter", "Inter-ExtraBold.ttf", 800], ["Anton", "Anton-Regular.ttf", 400],
  // Display faces from Anthropic's canvas-design skill (.claude/skills/canvas-design), SIL OFL (assets/fonts/*-OFL.txt).
  ["Gloock", "Gloock-Regular.ttf", 400], ["Big Shoulders", "BigShoulders-Bold.ttf", 800],
] as const).map(async ([name, file, weight]) => ({
  name, weight, style: "normal" as const, data: await readFile(path.join(process.cwd(), "assets/fonts", file)),
}))));

export type Word = { text: string; accent: boolean };

/** Largest title size (Anton capitals ≈ 0.5em wide) that fits the width in one to three lines; more lines leave room for fewer chart rows.
 *  `scale` multiplies the size steps for larger canvases (the tall poster). */
export function fitTitle(spec: Spec, width: number, scale = 1, charW = 0.5): { size: number; lines: Word[][] } {
  const words: Word[] = [
    ...spec.a.split(" ").filter(Boolean).map((text) => ({ text, accent: false })),
    ...spec.b.split(" ").filter(Boolean).map((text) => ({ text, accent: true })),
  ];
  const wrap = (size: number) => {
    const lines: Word[][] = [[]];
    let used = 0;
    for (const w of words) {
      const wWidth = w.text.length * size * charW;
      if (used > 0 && used + wWidth > width) { lines.push([]); used = 0; }
      lines[lines.length - 1].push(w);
      used += wWidth + size * 0.2;
    }
    return lines;
  };
  for (let step = 108; step >= 44; step -= 4) {
    const size = Math.round(step * scale);
    const lines = wrap(size);
    const maxLines = step >= 84 ? 1 : step >= 60 ? 2 : 3;
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = Math.round(44 * scale);
  return { size, lines: wrap(size).slice(0, 3) };
}

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** The headline as words, with the words of the entries it names marked for the accent colour. */
export function dekWords(text: string, focus: string[]) {
  const marks = new Set<number>();
  for (const name of focus) {
    const at = text.indexOf(name);
    if (at >= 0) for (let i = at; i < at + name.length; i++) marks.add(i);
  }
  const words: { text: string; hl: boolean }[] = [];
  let pos = 0;
  for (const w of text.split(" ")) {
    words.push({ text: w, hl: marks.has(pos) });
    pos += w.length + 1;
  }
  return words;
}

/** 5:3 poster that works as the chart itself (cards and X posts): a display title, the headline, and a main graphic
 *  chosen by what the numbers are (poster-art.tsx); the topic objects stay small in the top-right corner. */
export async function renderPoster(r: Ranking, headers: Record<string, string> = {}, look?: Look, H = POSTER_H, snapshotOnly = false, chart?: ArtKind) {
  const s = look ? lookSpec(r, look) : posterSpec(r);
  if (!s) return new Response("No poster for this ranking", { status: 404 });
  const t = s.tone ?? DARK;
  const pad = 44;
  const artW = 250;
  const bump = await posterBump(r, H < POSTER_H ? 5 : 6);
  const kind = chart ?? artKind(r);
  const face = bump ? TITLE_FONT.swarm : TITLE_FONT[kind];
  const { size, lines } = fitTitle(s, POSTER_W - pad * 2 - artW, 0.85, face.charW);
  const story = await rankingLeadStory(r, snapshotOnly);
  const dek = dekWords(story.text, story.focus);
  const note = callout(story.text, rankingTakeaways(r));
  const [hero, side1, side2] = s.art.map(artUrl);
  const sub = `${s.under ? `${s.under} · ` : ""}${storyPeriod(r)}`;

  const headerH = 24 + Math.round(size * 1.02) * lines.length + 34 + 62;
  const chartH = H - pad - headerH - 50 - 30;

  return new ImageResponse(
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", backgroundColor: t.bg, backgroundImage: `linear-gradient(150deg, ${t.bg} 0%, ${t.bg} 55%, ${t.light ? "#fbf3e3" : `${s.accent}22`} 100%)`, color: t.ink, fontFamily: "Inter" }}>
      <Backdrop t={t} s={s} w={POSTER_W} bunting={false} />
      <div style={{ display: "flex", position: "absolute", right: -120, top: -150, width: 520, height: 520, borderRadius: 520, backgroundImage: `radial-gradient(circle, ${s.accent}50 0%, ${s.accent}00 62%)` }} />
      {/* eslint-disable @next/next/no-img-element -- rendered by next/og, not the browser */}
      <img src={side1} width={74} height={74} style={{ position: "absolute", right: 214, top: 34, transform: "rotate(-14deg)" }} alt="" />
      <img src={side2} width={70} height={70} style={{ position: "absolute", right: 28, top: 150, transform: "rotate(12deg)" }} alt="" />
      <img src={hero} width={170} height={170} style={{ position: "absolute", right: 66, top: 40 }} alt="" />
      {/* eslint-enable @next/next/no-img-element */}
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: `${pad}px ${pad}px 16px` }}>
        <div style={{ display: "flex", alignItems: "center", height: 24, fontSize: 18, fontWeight: 600, letterSpacing: 3, color: t.muted }}>
          <div style={{ display: "flex", width: 28, height: 4, background: s.accent, marginRight: 12 }} />
          <span>{(s.over ?? "Ranked").toUpperCase()}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontFamily: face.family, fontWeight: face.family === "Big Shoulders" ? 800 : 400, fontSize: size, lineHeight: 1.02, letterSpacing: 0.5 }}>
          {lines.map((line, i) => (
            <div key={i} style={{ display: "flex" }}>
              {line.map((w, j) => <span key={j} style={{ color: w.accent ? s.accent : t.ink, marginRight: size * 0.2, flexShrink: 0 }}>{w.text}</span>)}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", height: 34, alignItems: "center", fontSize: 20, color: t.muted }}>{short(sub, 80)}</div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", height: 62, width: POSTER_W - pad * 2 - artW, fontSize: 23, lineHeight: 1.25, fontWeight: 600, overflow: "hidden" }}>
          {dek.map((w, i) => <span key={i} style={{ marginRight: 7, color: w.hl ? s.accent : t.ink, fontWeight: w.hl ? 800 : 600 }}>{w.text}</span>)}
        </div>
        <div style={{ display: "flex", height: chartH, marginTop: 8 }}>
          {bump ? <BumpArt r={r} b={bump} w={POSTER_W - pad * 2} h={chartH - 14} t={t} /> : <PosterArt kind={kind} r={r} w={POSTER_W - pad * 2} h={chartH} t={t} s={s} note={note} focus={story.focus} />}
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: "auto", paddingTop: 10, borderTop: `1px solid ${t.light ? "#2b1d0e22" : "#ffffff22"}`, fontSize: 16, color: t.muted }}>
          <span style={{ display: "flex", whiteSpace: "nowrap" }}>{short(`Source: ${r.source.name}`, 90)}</span>
          <span style={{ display: "flex", marginLeft: "auto", fontWeight: 800, letterSpacing: 3, color: s.accent }}>{SITE_URL.replace(/^https?:\/\//, "").toUpperCase()}</span>
        </div>
      </div>
    </div>,
    { width: POSTER_W, height: H, fonts: await loadFonts(), emoji: "twemoji", headers },
  );
}
