import "server-only";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { DARK, lookSpec, posterSpec, type Look, type Spec } from "./poster-spec";
import { chartRows, PosterChart, posterRows } from "./poster-charts";
import { storyPeriod } from "./story";
import type { Ranking } from "./types";

// Infographic-style card posters (Visual Capitalist thumbnails): a big two-tone display title, the real top
// entries as a labelled bar chart, and a cluster of three 3D objects for the topic from Microsoft Fluent Emoji
// (MIT, assets/poster-art/). Only popular and latest rankings get one (see posterSpec); no object appears on two
// posters, and no building or chart pictograms are used. Every number comes from storyBars(), as on the share card;
// the chart shape per poster is in poster-spec.ts and drawn by poster-charts.tsx.

export const POSTER_W = 960;
export const POSTER_H = 576;

const artCache = new Map<string, string>();
export function artUrl(name: string) {
  let url = artCache.get(name);
  if (!url) artCache.set(name, (url = `data:image/png;base64,${readFileSync(path.join(process.cwd(), "assets/poster-art", `${name}.png`)).toString("base64")}`));
  return url;
}

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 600 | 800; style: "normal" }[]> | undefined;
export const loadFonts = () => (fonts ??= Promise.all(([
  ["Inter", "Inter-Regular.ttf", 400], ["Inter", "Inter-SemiBold.ttf", 600], ["Inter", "Inter-ExtraBold.ttf", 800], ["Anton", "Anton-Regular.ttf", 400],
] as const).map(async ([name, file, weight]) => ({
  name, weight, style: "normal" as const, data: await readFile(path.join(process.cwd(), "assets/fonts", file)),
}))));

export type Word = { text: string; accent: boolean };

/** Largest title size (Anton capitals ≈ 0.5em wide) that fits the width in one to three lines; more lines leave room for fewer chart rows.
 *  `scale` multiplies the size steps for larger canvases (the tall poster). */
export function fitTitle(spec: Spec, width: number, scale = 1): { size: number; lines: Word[][] } {
  const words: Word[] = [
    ...spec.a.split(" ").filter(Boolean).map((text) => ({ text, accent: false })),
    ...spec.b.split(" ").filter(Boolean).map((text) => ({ text, accent: true })),
  ];
  const wrap = (size: number) => {
    const lines: Word[][] = [[]];
    let used = 0;
    for (const w of words) {
      const wWidth = w.text.length * size * 0.5;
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

export async function renderPoster(r: Ranking, headers: Record<string, string> = {}, look?: Look) {
  const s = look ? lookSpec(r, look) : posterSpec(r);
  if (!s) return new Response("No poster for this ranking", { status: 404 });
  const t = s.tone ?? DARK;
  const pad = 40;
  const { size, lines } = fitTitle(s, POSTER_W - pad * 2);
  // Room between the subtitle and the source line, for the chart.
  const chartHeight = POSTER_H - pad - 24 - Math.round(size * 1.02) * lines.length - 34 - 52 - 16;
  const rows = posterRows(r, chartRows(s.chart, chartHeight));
  const [hero, side1, side2] = s.art.map(artUrl);
  const sub = `${s.under ? `${s.under} · ` : ""}${storyPeriod(r)}`;

  return new ImageResponse(
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", backgroundColor: t.bg, backgroundImage: `linear-gradient(135deg, ${t.bg} 0%, ${t.bg} 50%, ${t.light ? "#fbf3e3" : `${s.accent}2e`} 100%)`, color: t.ink, fontFamily: "Inter" }}>
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: "100%", height: "100%", backgroundImage: `radial-gradient(circle, ${t.dots} 1.2px, transparent 1.3px)`, backgroundSize: "10px 10px" }} />
      <div style={{ display: "flex", position: "absolute", right: -110, bottom: -150, width: 620, height: 620, borderRadius: 620, backgroundImage: `radial-gradient(circle, ${s.accent}5c 0%, ${s.accent}00 62%)` }} />
      <div style={{ display: "flex", position: "absolute", right: 76, bottom: 64, width: 230, height: 34, borderRadius: 120, backgroundImage: `radial-gradient(ellipse, ${t.light ? "#5a3a1a55" : "#000000a0"} 0%, #00000000 70%)` }} />
      {/* eslint-disable @next/next/no-img-element -- rendered by next/og, not the browser */}
      <img src={side1} width={104} height={104} style={{ position: "absolute", right: 292, bottom: 262, transform: "rotate(-14deg)" }} alt="" />
      <img src={side2} width={100} height={100} style={{ position: "absolute", right: 30, bottom: 300, transform: "rotate(12deg)" }} alt="" />
      <img src={hero} width={280} height={280} style={{ position: "absolute", right: 52, bottom: 74 }} alt="" />
      {/* eslint-enable @next/next/no-img-element */}
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: `${pad}px ${pad}px 20px` }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 17, fontWeight: 600, letterSpacing: 3, color: t.muted }}>
          <div style={{ display: "flex", width: 26, height: 4, background: s.accent, marginRight: 12 }} />
          <span>{(s.over ?? "Ranked").toUpperCase()}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Anton", fontSize: size, lineHeight: 1.02, marginTop: 6, letterSpacing: 0.5 }}>
          {lines.map((line, i) => (
            <div key={i} style={{ display: "flex" }}>
              {line.map((w, j) => <span key={j} style={{ color: w.accent ? s.accent : t.ink, marginRight: size * 0.2 }}>{w.text}</span>)}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 18, color: t.muted, marginTop: 8 }}>{short(sub, 80)}</div>
        <div style={{ display: "flex", marginTop: "auto" }}>
          <PosterChart kind={s.chart} r={r} rows={rows} t={t} accent={s.accent} height={chartHeight} />
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 12, paddingTop: 10, borderTop: `1px solid ${t.light ? "#2b1d0e22" : "#ffffff22"}`, fontSize: 14, color: t.muted }}>
          <span>{short(`Source: ${r.source.name}`, 90)}</span>
          <span style={{ marginLeft: "auto", fontWeight: 800, letterSpacing: 2, color: s.accent }}>ALLRANKS</span>
        </div>
      </div>
    </div>,
    { width: POSTER_W, height: POSTER_H, fonts: await loadFonts(), emoji: "twemoji", headers },
  );
}
