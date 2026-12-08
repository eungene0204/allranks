import "server-only";
import { ImageResponse } from "next/og";
import { artUrl, fitTitle, loadFonts } from "./poster";
import { DARK, lookSpec, posterSpec, type Look, type Spec, type Tone } from "./poster-spec";
import { SITE_URL } from "./site";
import { ranked } from "./format";
import { ORDINAL_UNIT, rankingStory, storyBars, storyPeriod, type StoryBar } from "./story";
import type { Ranking } from "./types";

// Tall (4:5) poster for feeds that favour portrait images: the same spec as the landscape card (poster.tsx), laid out
// like a magazine infographic: kicker and a full-width display title, the headline from rankingStory() as the dek,
// the topic objects beside it, then a ranked bar list that fills the rest of the canvas. Values come from storyBars(),
// so the poster matches the page table; the headline's entries take the accent and the rest stay grey.

export const TALL_W = 1080;
export const TALL_H = 1350;
const PAD = 56;
const TOP_ROWS = 10;

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** The headline as words, with the words of the entries it names marked for the accent colour. */
function dekWords(text: string, focus: string[]) {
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

type RowProps = { x: StoryBar; t: Tone; s: Spec; height: number; valueShown: boolean; barMax: number; nameW: number; nameMax: number };

function Row({ x, t, s, height, valueShown, barMax, nameW, nameMax }: RowProps) {
  const lead = x.rank === 1;
  const grey = t.light ? "#2b1d0e38" : "#ffffff3d";
  const font = Math.min(30, Math.round(height * 0.42));
  const badge = Math.round(height * 0.6);
  return <div style={{ display: "flex", alignItems: "center", height }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: badge, height: badge, borderRadius: badge, marginRight: 16, background: x.hl ? s.accent : t.track, color: x.hl ? (t.light ? "#fff" : "#111") : t.muted, fontFamily: "Anton", fontSize: Math.round(badge * 0.55) }}>{x.rank}</div>
    <span style={{ display: "flex", width: nameW, marginRight: 14, fontSize: font, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", color: x.hl ? t.ink : t.muted }}>{`${x.flag ? `${x.flag} ` : ""}${short(displayName(x), nameMax)}`}</span>
    {x.pct !== null && <div style={{ display: "flex", width: Math.max(12, (x.pct / 100) * barMax), height: Math.round(height * 0.56), borderRadius: 6, backgroundImage: x.hl ? `linear-gradient(90deg, ${s.accent}99, ${s.accent})` : `linear-gradient(90deg, ${grey}, ${grey})` }} />}
    {valueShown && <span style={{ display: "flex", marginLeft: 14, fontFamily: lead ? "Anton" : "Inter", fontSize: lead ? Math.round(font * 1.35) : font, fontWeight: 800, color: x.hl ? s.accent : t.ink }}>{short(x.formatted, 14)}</span>}
  </div>;
}

const displayName = (x: StoryBar) => x.name.replace(/ — .*$/, "");

export async function renderTallPoster(r: Ranking, headers: Record<string, string> = {}, look?: Look) {
  const s = look ? lookSpec(r, look) : posterSpec(r);
  if (!s) return new Response("No poster for this ranking", { status: 404 });
  const t = s.tone ?? DARK;
  const { size, lines } = fitTitle(s, TALL_W - PAD * 2, 1.5);
  const story = rankingStory(r);
  const dek = dekWords(story.text, story.focus);
  const [hero, side1, side2] = s.art.map(artUrl);

  // Height left for the bar list after the header (kicker, title, subtitle, dek + objects) and the footer.
  const titleH = Math.round(size * 1.02) * lines.length;
  const headerH = 30 + titleH + 44 + 250;
  const chartH = TALL_H - PAD - headerH - 84;
  // Ordinal lists (editorial orders, "Rank" values) show the rank badge only; the number would repeat it.
  const valueShown = r.unit !== "Rank" && !ORDINAL_UNIT.test(r.unit);
  // storyBars drops lengths when any row in the ranking is negative; the top rows can still be drawn from zero when
  // every one of them is positive (fastest growth: the top 10 are all above zero even though the tail is not).
  const negatives = valueShown && r.items.some((e) => e.value < 0);
  const top = ranked(r).slice(0, TOP_ROWS);
  const max = Math.max(...top.map((e) => e.value));
  const bars = storyBars(r, TOP_ROWS).map((b, i) =>
    b.pct === null && negatives && max > 0 && top.every((e) => e.value > 0) ? { ...b, pct: (top[i].value / max) * 100 } : b);
  const rowH = Math.min(96, Math.floor(chartH / Math.max(bars.length, 1)));
  const font = Math.min(30, Math.round(rowH * 0.42));
  // Name column as wide as the longest name needs (Inter semibold ≤ 0.6em a character, flag ≈ 1.6em), within limits;
  // names are cut only when they would not fit the widest column.
  const valueW = valueShown ? 230 : 20;
  const nameRoom = valueShown ? 380 : 560;
  const nameW = Math.min(nameRoom, Math.max(200, Math.max(...bars.map((b) => displayName(b).length)) * font * 0.6 + font * 1.6));
  const nameMax = Math.floor((nameW - font * 1.6) / (font * 0.56));
  const barMax = TALL_W - PAD * 2 - Math.round(rowH * 0.6) - 16 - nameW - 14 - valueW;
  const sub = `${s.under ? `${s.under} · ` : ""}${storyPeriod(r)}`;

  return new ImageResponse(
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", backgroundColor: t.bg, backgroundImage: `linear-gradient(160deg, ${t.bg} 0%, ${t.bg} 55%, ${t.light ? "#fbf3e3" : `${s.accent}26`} 100%)`, color: t.ink, fontFamily: "Inter" }}>
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: "100%", height: "100%", backgroundImage: `radial-gradient(circle, ${t.dots} 1.4px, transparent 1.5px)`, backgroundSize: "12px 12px" }} />
      <div style={{ display: "flex", position: "absolute", right: -160, top: headerH - 330, width: 720, height: 720, borderRadius: 720, backgroundImage: `radial-gradient(circle, ${s.accent}55 0%, ${s.accent}00 62%)` }} />
      {/* eslint-disable @next/next/no-img-element -- rendered by next/og, not the browser */}
      <img src={side1} width={110} height={110} style={{ position: "absolute", right: 300, top: PAD + 30 + titleH + 70, transform: "rotate(-14deg)" }} alt="" />
      <img src={side2} width={104} height={104} style={{ position: "absolute", right: PAD - 6, top: PAD + 30 + titleH + 40, transform: "rotate(12deg)" }} alt="" />
      <img src={hero} width={250} height={250} style={{ position: "absolute", right: PAD + 40, top: PAD + 30 + titleH + 64 }} alt="" />
      {/* eslint-enable @next/next/no-img-element */}
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: `${PAD}px ${PAD}px 28px` }}>
        <div style={{ display: "flex", alignItems: "center", height: 30, fontSize: 22, fontWeight: 600, letterSpacing: 4, color: t.muted }}>
          <div style={{ display: "flex", width: 34, height: 5, background: s.accent, marginRight: 14 }} />
          <span>{(s.over ?? "Ranked").toUpperCase()}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Anton", fontSize: size, lineHeight: 1.02, letterSpacing: 0.5 }}>
          {lines.map((line, i) => (
            <div key={i} style={{ display: "flex" }}>
              {line.map((w, j) => <span key={j} style={{ color: w.accent ? s.accent : t.ink, marginRight: size * 0.2 }}>{w.text}</span>)}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", height: 44, alignItems: "center", fontSize: 24, color: t.muted }}>{short(sub, 70)}</div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: 250, width: 560 }}>
          <div style={{ display: "flex", width: 60, height: 3, background: t.track, marginBottom: 18 }} />
          <div style={{ display: "flex", flexWrap: "wrap", fontSize: 34, lineHeight: 1.3, fontWeight: 600 }}>
            {dek.map((w, i) => <span key={i} style={{ marginRight: 9, color: w.hl ? s.accent : t.ink, fontWeight: w.hl ? 800 : 600 }}>{w.text}</span>)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: chartH }}>
          {bars.map((x) => <Row key={`${x.rank}-${x.name}`} x={x} t={t} s={s} height={rowH} valueShown={valueShown} barMax={barMax} nameW={nameW} nameMax={nameMax} />)}
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: "auto", paddingTop: 14, borderTop: `1px solid ${t.light ? "#2b1d0e22" : "#ffffff22"}`, fontSize: 19, color: t.muted }}>
          <span style={{ display: "flex", whiteSpace: "nowrap" }}>{short(`Source: ${r.source.name}`, 64)}</span>
          <span style={{ display: "flex", marginLeft: "auto", fontWeight: 800, letterSpacing: 3, color: s.accent }}>{SITE_URL.replace(/^https?:\/\//, "").toUpperCase()}</span>
        </div>
      </div>
    </div>,
    { width: TALL_W, height: TALL_H, fonts: await loadFonts(), emoji: "twemoji", headers },
  );
}
