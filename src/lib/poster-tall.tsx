import "server-only";
import { ImageResponse } from "next/og";
import { artUrl, dekWords, fitTitle, loadFonts } from "./poster";
import { DARK, lookSpec, posterSpec, type Look } from "./poster-spec";
import { SITE_URL } from "./site";
import { barList, BarListView, listLayout } from "./poster-bars";
import { artKind, PosterArt, TITLE_FONT, type ArtKind } from "./poster-art";
import { Backdrop, BumpArt, callout, DivergingTowerArt, posterBump, TowerArt, towerFits } from "./poster-feature";
import { ranked } from "./format";
import { rankingLeadStory } from "./lead-story";
import { rankingTakeaways, storyPeriod } from "./story";
import type { Ranking } from "./types";

// Tall (4:5) poster for feeds that favour portrait images: the same spec as the landscape card (poster.tsx), laid out
// like a magazine infographic: kicker and a full-width display title, the headline from rankingStory() as the dek,
// the topic objects beside it, then a ranked bar list that fills the rest of the canvas. Values come from storyBars(),
// so the poster matches the page table; the headline's entries take the accent and the rest stay grey. Under the bars,
// a median row for the whole list (the "world average" bar of editorial posters) and one takeaway in a callout strip.

export const TALL_W = 1080;
export const TALL_H = 1350;
const PAD = 56;
const TOP_ROWS = 10;

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export async function renderTallPoster(r: Ranking, headers: Record<string, string> = {}, look?: Look, snapshotOnly = false, chart?: ArtKind) {
  const s = look ? lookSpec(r, look) : posterSpec(r);
  if (!s) return new Response("No poster for this ranking", { status: 404 });
  const t = s.tone ?? DARK;
  const bump = await posterBump(r, 10);
  const base = chart ?? artKind(r);
  // Signature layouts: the rank race, and the bar tower for score-like lists (the topic object drawn large over it).
  const layout = bump ? "bump" : base === "swarm" && towerFits(r) ? "tower" : base === "diverging" ? "dtower" : "art";
  const compact = layout !== "art";
  const face = layout === "bump" || layout === "dtower" ? TITLE_FONT.swarm : layout === "tower" ? TITLE_FONT.mosaic : TITLE_FONT[base];
  const objW = compact ? 190 : 0;
  const { size, lines } = fitTitle(s, TALL_W - PAD * 2 - objW, 1.5, face.charW);
  const story = await rankingLeadStory(r, snapshotOnly);
  const dek = dekWords(story.text, story.focus);
  const [hero, side1, side2] = s.art.map(artUrl);

  const titleH = Math.round(size * 1.02) * lines.length;
  const dekH = compact ? 96 : 250;
  const headerH = 30 + titleH + 44 + dekH;
  const note = callout(story.text, rankingTakeaways(r));
  const noteH = note && layout !== "bump" ? 104 : 0;
  const chartH = TALL_H - PAD - headerH - 84 - noteH;
  const list = barList(r, TOP_ROWS, true);
  const l = listLayout(list, TALL_W - PAD * 2, chartH, { maxRow: 96, maxFont: 30, minFont: 20, nameRoom: 380, valueW: 230 });
  const pills = ranked(r).slice(0, TOP_ROWS).every((x) => x.value > 0) && r.unit !== "Rank";
  const sub = `${s.under ? `${s.under} · ` : ""}${storyPeriod(r)}`;
  const chartW = TALL_W - PAD * 2;

  return new ImageResponse(
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", backgroundColor: t.bg, backgroundImage: `linear-gradient(160deg, ${t.bg} 0%, ${t.bg} 55%, ${t.light ? "#fbf3e3" : `${s.accent}26`} 100%)`, color: t.ink, fontFamily: "Inter" }}>
      <Backdrop t={t} s={s} w={TALL_W} bunting={!!t.light} />
      <div style={{ display: "flex", position: "absolute", right: -160, top: compact ? -260 : headerH - 330, width: 720, height: 720, borderRadius: 720, backgroundImage: `radial-gradient(circle, ${s.accent}55 0%, ${s.accent}00 62%)` }} />
      {/* eslint-disable @next/next/no-img-element -- rendered by next/og, not the browser */}
      {compact ? <>
        <img src={layout === "bump" ? hero : side1} width={170} height={170} style={{ position: "absolute", right: PAD - 10, top: PAD + 20 }} alt="" />
        <img src={layout === "bump" ? side1 : side2} width={80} height={80} style={{ position: "absolute", right: PAD + 150, top: PAD + 150, transform: "rotate(-12deg)" }} alt="" />
      </> : <>
        <img src={side1} width={110} height={110} style={{ position: "absolute", right: 300, top: PAD + 30 + titleH + 70, transform: "rotate(-14deg)" }} alt="" />
        <img src={side2} width={104} height={104} style={{ position: "absolute", right: PAD - 6, top: PAD + 30 + titleH + 40, transform: "rotate(12deg)" }} alt="" />
        <img src={hero} width={250} height={250} style={{ position: "absolute", right: PAD + 40, top: PAD + 30 + titleH + 64 }} alt="" />
      </>}
      {/* eslint-enable @next/next/no-img-element */}
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: `${PAD}px ${PAD}px 28px` }}>
        <div style={{ display: "flex", alignItems: "center", height: 30, fontSize: 22, fontWeight: 600, letterSpacing: 4, color: t.muted }}>
          <div style={{ display: "flex", width: 34, height: 5, background: s.accent, marginRight: 14 }} />
          <span>{(s.over ?? "Ranked").toUpperCase()}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontFamily: face.family, fontWeight: face.family === "Big Shoulders" ? 800 : 400, fontSize: size, lineHeight: 1.02, letterSpacing: 0.5 }}>
          {lines.map((line, i) => (
            <div key={i} style={{ display: "flex" }}>
              {line.map((w, j) => <span key={j} style={{ color: w.accent ? s.accent : t.ink, marginRight: size * 0.2, flexShrink: 0 }}>{w.text}</span>)}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", height: 44, alignItems: "center", fontSize: 24, color: t.muted }}>{short(sub, 70)}</div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: dekH, width: compact ? chartW - objW : 560 }}>
          {!compact && <div style={{ display: "flex", width: 60, height: 3, background: t.track, marginBottom: 18 }} />}
          <div style={{ display: "flex", flexWrap: "wrap", fontSize: compact ? 29 : 34, lineHeight: 1.3, fontWeight: 600 }}>
            {dek.map((w, i) => <span key={i} style={{ marginRight: 9, color: w.hl ? s.accent : t.ink, fontWeight: w.hl ? 800 : 600 }}>{w.text}</span>)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: chartH }}>
          {layout === "bump" ? <BumpArt r={r} b={bump!} w={chartW} h={chartH - 10} t={t} />
            : layout === "tower" ? <TowerArt r={r} w={chartW} h={chartH - 10} t={t} s={s} hero={hero} />
            : layout === "dtower" ? <DivergingTowerArt r={r} w={chartW} h={chartH - 10} t={t} s={s} hero={hero} />
            : base === "list" && !pills ? <BarListView list={list} t={t} s={s} l={l} />
            : <PosterArt kind={base} r={r} w={chartW} h={chartH - 30} t={t} s={s} note={note} />}
        </div>
        {noteH > 0 && <div style={{ display: "flex", alignItems: "center", height: noteH - 20, marginBottom: 20, padding: "0 22px", borderRadius: 12, background: t.light ? "#2b1d0e0f" : "#ffffff10", border: `1.5px solid ${t.light ? "#2b1d0e33" : "#ffffff26"}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 38, height: 38, borderRadius: 38, marginRight: 18, flexShrink: 0, background: s.accent, color: t.light ? "#fff" : "#111", fontFamily: "Gloock", fontSize: 26 }}>i</div>
          <span style={{ display: "flex", fontFamily: "Gloock", fontSize: 23, lineHeight: 1.3, color: t.ink }}>{short(note!, 150)}</span>
        </div>}
        <div style={{ display: "flex", alignItems: "center", marginTop: "auto", paddingTop: 14, borderTop: `1px solid ${t.light ? "#2b1d0e22" : "#ffffff22"}`, fontSize: 19, color: t.muted }}>
          <span style={{ display: "flex", whiteSpace: "nowrap" }}>{short(`Source: ${r.source.name}`, 64)}</span>
          <span style={{ display: "flex", marginLeft: "auto", fontWeight: 800, letterSpacing: 3, color: s.accent }}>{SITE_URL.replace(/^https?:\/\//, "").toUpperCase()}</span>
        </div>
      </div>
    </div>,
    { width: TALL_W, height: TALL_H, fonts: await loadFonts(), emoji: "twemoji", headers },
  );
}
