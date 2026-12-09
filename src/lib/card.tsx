import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { BRAND, CARD_FORMATS, type CardFormat, type CardTemplate, rankColor } from "./brand";
import { SITE_URL } from "./site";
import { rankingLeadStory } from "./lead-story";
import { storyBars, storyPeriod } from "./story";
import type { Ranking } from "./types";

// Branded share cards (see docs/brand-style-guide.md). One renderer serves the public card route,
// the OG image and the /studio editor, so every exported graphic carries the same signature.

type FontWeight = 400 | 600 | 800;
let fonts: Promise<{ name: string; data: Buffer; weight: FontWeight; style: "normal" }[]> | undefined;
const loadFonts = () => (fonts ??= Promise.all(([
  ["Inter-Regular.ttf", 400], ["Inter-SemiBold.ttf", 600], ["Inter-ExtraBold.ttf", 800],
] as const).map(async ([file, weight]) => ({
  name: "Inter", weight, style: "normal" as const,
  data: await readFile(path.join(process.cwd(), "assets/fonts", file)),
}))));

export type CardOptions = {
  format: CardFormat;
  template: CardTemplate;
  /** Keep the snapshot headline (`?story=snapshot`, for cards shown beside it, e.g. the Daily Chart). */
  snapshot?: boolean;
  /** Studio overrides; the public route never passes these. */
  headline?: string;
  subtitle?: string;
  rows?: number;
};

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export async function renderCard(r: Ranking, o: CardOptions, headers: Record<string, string> = {}) {
  const { width, height } = CARD_FORMATS[o.format];
  const wide = o.format === "wide";
  const tall = o.format === "story";
  const pad = wide ? 52 : 72;
  const lead = await rankingLeadStory(r, o.snapshot);
  const headline = short(o.headline?.trim() || lead.text, wide ? 90 : 120);
  // Wraps to a second line rather than cutting the unit mid-word; the cap only guards against runaway titles.
  const subtitle = short(o.subtitle?.trim() || `${r.title} · ${r.unit}`, wide ? 95 : 130);
  // A subtitle past ~62 characters wraps on the 1080px formats: one bar row gives up its room so nothing is squeezed.
  const twoLineSub = !wide && subtitle.length > 62;
  const domain = SITE_URL.replace(/^https?:\/\//, "");

  const body = o.template === "leader" ? <Leader r={r} wide={wide} focus={lead.focus} rows={o.rows ?? (o.format === "portrait" ? 5 : o.format === "story" ? 10 : 3)} /> : <Bars r={r} wide={wide} focus={lead.focus} rows={o.rows ?? CARD_FORMATS[o.format].rows - (twoLineSub ? 1 : 0)} />;

  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: pad, background: BRAND.paper, color: BRAND.ink, fontFamily: "Inter" }}>
      <div style={{ display: "flex", flexShrink: 0, alignItems: "center", gap: 14, fontSize: wide ? 20 : 26, fontWeight: 800, letterSpacing: 2, color: BRAND.accentInk }}>
        <div style={{ display: "flex", width: 14, height: wide ? 28 : 36, background: BRAND.accent }} />
        <span>ALLRANKS</span>
        <span style={{ marginLeft: "auto", fontWeight: 400, letterSpacing: 0, color: BRAND.muted }}>{storyPeriod(r)}</span>
      </div>
      <div style={{ display: "flex", flexShrink: 0, fontSize: wide ? 42 : tall ? 64 : 56, fontWeight: 800, letterSpacing: -1, lineHeight: 1.12, marginTop: wide ? 18 : 30 }}>{headline}</div>
      <div style={{ display: "flex", flexShrink: 0, fontSize: wide ? 22 : 28, color: BRAND.muted, marginTop: 12 }}>{subtitle}</div>
      {body}
      <div style={{ display: "flex", flexShrink: 0, flexDirection: "column", marginTop: "auto", paddingTop: 14, borderTop: `3px solid ${BRAND.accent}`, fontSize: wide ? 17 : 22, color: BRAND.muted }}>
        <span>{short(`Source: ${r.source.name}`, wide ? 120 : 80)}</span>
        <span style={{ marginTop: 6, color: BRAND.ink, fontWeight: 800 }}>{domain}/ranking/{short(r.id, 60)}</span>
      </div>
    </div>,
    { width, height, fonts: await loadFonts(), headers },
  );
}

function Bars({ r, wide, rows, focus }: { r: Ranking; wide: boolean; rows: number; focus: string[] }) {
  const bars = storyBars(r, rows, focus);
  const rowHeight = wide ? 50 : 62;
  const size = wide ? 24 : 30;
  return <div style={{ display: "flex", flexDirection: "column", flexShrink: 1, overflow: "hidden", marginTop: wide ? 22 : 36 }}>
    {bars.map((b) => <div key={`${b.rank}-${b.name}`} style={{ display: "flex", flexShrink: 0, alignItems: "center", height: rowHeight, gap: 16, borderTop: `1px solid ${BRAND.line}` }}>
      <span style={{ display: "flex", width: wide ? 44 : 56, fontSize: size, fontWeight: 800, color: rankColor(b.hl) }}>{b.rank}</span>
      <span style={{ display: "flex", width: wide ? 360 : 380, fontSize: size, fontWeight: b.hl ? 800 : 600 }}>{short(b.name, wide ? 26 : 22)}</span>
      <div style={{ display: "flex", flex: 1, height: wide ? 16 : 22, background: b.pct === null ? "transparent" : BRAND.track, borderRadius: 4 }}>
        {b.pct !== null && <div style={{ display: "flex", width: `${Math.max(b.pct, 1.5).toFixed(1)}%`, height: "100%", background: b.hl ? BRAND.accent : BRAND.gray, borderRadius: 4 }} />}
      </div>
      <span style={{ display: "flex", justifyContent: "flex-end", width: wide ? 200 : 210, fontSize: size, fontWeight: 600 }}>{short(b.formatted, 14)}</span>
    </div>)}
  </div>;
}

/** Big #1 with its value, then the runners-up: for lists whose point is who leads. */
function Leader({ r, wide, rows, focus }: { r: Ranking; wide: boolean; rows: number; focus: string[] }) {
  const [first, ...rest] = storyBars(r, 1 + Math.min(rows, wide ? 3 : 14), focus);
  if (!first) return null;
  const size = wide ? 24 : 30;
  return <div style={{ display: "flex", flexDirection: wide ? "row" : "column", flexShrink: 1, overflow: "hidden", gap: wide ? 40 : 28, marginTop: wide ? 24 : 44 }}>
    <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, width: wide ? 520 : "100%", padding: wide ? 24 : 36, background: BRAND.track, borderLeft: `10px solid ${BRAND.accent}` }}>
      <span style={{ fontSize: wide ? 22 : 28, fontWeight: 800, color: BRAND.accentInk }}>#1</span>
      <span style={{ fontSize: wide ? 44 : 64, fontWeight: 800, letterSpacing: -1, lineHeight: 1.1 }}>{short(first.name, 28)}</span>
      <span style={{ fontSize: wide ? 34 : 48, fontWeight: 600, color: BRAND.accentInk, marginTop: 8 }}>{first.formatted}</span>
    </div>
    <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, ...(wide ? { flex: 1 } : {}) }}>
      {rest.map((b) => <div key={`${b.rank}-${b.name}`} style={{ display: "flex", flexShrink: 0, alignItems: "center", gap: 16, height: wide ? 46 : 60, borderTop: `1px solid ${BRAND.line}`, fontSize: size }}>
        <span style={{ display: "flex", width: 48, fontWeight: 800, color: rankColor(b.hl) }}>{b.rank}</span>
        <span style={{ display: "flex", flex: 1, fontWeight: 600 }}>{short(b.name, wide ? 18 : 34)}</span>
        <span style={{ display: "flex", fontWeight: 600 }}>{short(b.formatted, 14)}</span>
      </div>)}
    </div>
  </div>;
}

/** Studio overrides are honoured in development, or with ?key= matching STUDIO_KEY, so the public route cannot
 *  be used to put arbitrary words under the AllRanks signature. */
export function studioAllowed(key: string | null | undefined) {
  if (process.env.NODE_ENV !== "production") return true;
  const secret = process.env.STUDIO_KEY;
  return Boolean(secret && key && key === secret);
}
