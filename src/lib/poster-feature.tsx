import "server-only";
import { countryInfo } from "./data";
import { formatValue, ranked } from "./format";
import type { Spec, Tone } from "./poster-spec";
import { annualSeries } from "./ranking-history";
import type { RankedEntry, Ranking } from "./types";

// Signature pieces of the poster art (see .claude/skills/poster-generator, "signature layouts"):
//   bump   a rank race: the top entries in three years of the ranking's own source, pills coloured by world region,
//          curves following each country between columns (and off the bottom when it leaves the top)
//   tower  a long ranked bar tower (portrait poster) with the topic object drawn large over the bars' quiet side
//   Flag   round flag badges; Backdrop  gingham and bunting for the light, playful tones; region colours
// Values come from the ranking rows (latest column, tower) or from annualSeries() (earlier bump columns, the same
// series the page's history chart uses), always through formatValue().

const REGION_COLOR: Record<string, [light: string, dark: string]> = {
  Americas: ["#1f6fb2", "#3d93dd"],
  Europe: ["#7f8f22", "#a5b83a"],
  Asia: ["#e0454b", "#f2585e"],
  Africa: ["#e08a2c", "#f3a14a"],
  Oceania: ["#22998f", "#33b8ac"],
};
export const regionOf = (code?: string) => (code && countryInfo(code)?.region) || "";
export const regionColor = (region: string, t: Tone) => (REGION_COLOR[region] ?? ["#8a8a8a", "#9aa0a6"])[t.light ? 0 : 1];

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const svg = (w: number, h: number, body: string) =>
  `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`).toString("base64")}`;

/** A flag emoji cropped to a round badge with a ring. */
export function Flag({ flag, d, ring }: { flag: string; d: number; ring: string }) {
  return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: d, height: d, borderRadius: d, overflow: "hidden", border: `${Math.max(2, Math.round(d * 0.07))}px solid ${ring}`, background: "#ffffff", flexShrink: 0 }}>
    <span style={{ display: "flex", fontSize: Math.round(d * 1.55), lineHeight: 1 }}>{flag}</span>
  </div>;
}

/** Background pattern: gingham (and bunting along the top) on light tones, the dot screen on dark ones. */
export function Backdrop({ t, s, w, bunting }: { t: Tone; s: Spec; w: number; bunting: boolean }) {
  if (!t.light) return <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: "100%", height: "100%", backgroundImage: `radial-gradient(circle, ${t.dots} 1.3px, transparent 1.4px)`, backgroundSize: "11px 11px" }} />;
  const cell = Math.round(w / 40);
  const flags = Math.ceil(w / 64);
  const tri = Array.from({ length: flags }, (_, i) => {
    const x = i * 64, sag = Math.sin((i / (flags - 1)) * Math.PI) * 10;
    const fill = [s.accent, "#7fb7e6", "#f1d36b", "#9ccf7a"][i % 4];
    return `<path d="M${x + 4} ${4 + sag} L${x + 60} ${4 + sag} L${x + 32} ${40 + sag} Z" fill="${fill}" opacity="0.85"/>`;
  }).join("");
  return <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}>
    <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: "100%", height: "100%", backgroundImage: `linear-gradient(90deg, ${s.accent}12 50%, transparent 50%), linear-gradient(0deg, ${s.accent}12 50%, transparent 50%)`, backgroundSize: `${cell}px ${cell}px` }} />
    {bunting && <>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
      <img src={svg(w, 56, `<path d="M0 4 Q${w / 2} 28 ${w} 4" stroke="${t.muted}" stroke-width="2" fill="none"/>${tri}`)} width={w} height={56} style={{ position: "absolute", left: 0, top: -4 }} alt="" />
    </>}
  </div>;
}

/** Region chips for posters that colour by world region. */
export function RegionLegend({ regions, t, size = 16 }: { regions: string[]; t: Tone; size?: number }) {
  return <div style={{ display: "flex", alignItems: "center" }}>
    {regions.map((g) => <div key={g} style={{ display: "flex", alignItems: "center", marginLeft: size, fontSize: size, fontWeight: 600, color: t.ink }}>
      <div style={{ display: "flex", width: size * 0.9, height: size * 0.9, borderRadius: size, background: regionColor(g, t), marginRight: size * 0.4 }} />
      <span>{g}</span>
    </div>)}
  </div>;
}

/** A takeaway the poster does not already say: not the top-3 line (the bars show it), not the median (its own row),
 *  and not the dek's own claim (regional make-up of the top 10, or a multiple of the runner-up). */
export function callout(dek: string, takeaways: string[]): string | undefined {
  return takeaways.slice(1).find((line) =>
    !/median/i.test(line)
    && !(/^By region/.test(line) && /top 10/.test(dek))
    && !(/times the value/.test(line) && /×/.test(dek)));
}

// ── bump: the rank race ──────────────────────────────────────────────────────────────────────────────────────────

/** Country rankings whose story is who overtook whom; they get the rank race when their source has a history. */
const BUMP_IDS = new Set(["gdp-nominal", "population", "gdp-per-capita"]);

type BumpRow = { code: string; e: RankedEntry; value: number; rank: number };
export type Bump = { years: number[]; cols: BumpRow[][] };

/** Top `n` of the listed countries in the earliest year of the source's window, a middle year, and the ranking's own rows. */
export async function posterBump(r: Ranking, n: number): Promise<Bump | null> {
  if (!BUMP_IDS.has(r.id)) return null;
  const series = await annualSeries(r).catch(() => null);
  if (!series) return null;
  const entries = ranked(r).filter((x) => x.country);
  const byCode = new Map(entries.map((x) => [x.country!, x]));
  const years = [...series.byYear.keys()].filter((y) => y < r.year && [...byCode.keys()].filter((c) => series.byYear.get(y)!.has(c)).length >= byCode.size * 0.8).sort((a, b) => a - b);
  if (years.length < 2 || r.year - years[0] < 4) return null;
  const first = years[0];
  const mid = years.reduce((best, y) => (Math.abs(y - (first + r.year) / 2) < Math.abs(best - (first + r.year) / 2) ? y : best), years[years.length - 1]);
  const col = (y: number): BumpRow[] => {
    const values = series.byYear.get(y)!;
    return [...byCode.keys()].filter((c) => values.has(c)).map((c) => ({ code: c, e: byCode.get(c)!, value: values.get(c)! * series.scale, rank: 0 }))
      .sort((a, b) => (r.order === "asc" ? a.value - b.value : b.value - a.value)).slice(0, n).map((x, i) => ({ ...x, rank: i + 1 }));
  };
  const latest = entries.slice(0, n).map((e, i) => ({ code: e.country!, e, value: e.value, rank: i + 1 }));
  return { years: [first, mid, r.year], cols: [col(first), col(mid), latest] };
}

export function BumpArt({ r, b, w, h, t }: { r: Ranking; b: Bump; w: number; h: number; t: Tone }) {
  const n = b.cols[2].length;
  const headH = Math.round(Math.min(46, h * 0.09));
  const legH = Math.round(headH * 0.62);
  const top = legH + headH;
  const rowH = (h - top) / n;
  const pillH = Math.round(Math.min(rowH * 0.74, 66));
  const colW = Math.min(310, (w - 2 * 90) / 3);
  const xs = [0, (w - colW) / 2, w - colW];
  const yOf = (rank: number) => top + (rank - 0.5) * rowH;
  const flagD = Math.round(pillH * 0.98);
  const curve = (x1: number, y1: number, x2: number, y2: number, color: string) => {
    const mx = (x1 + x2) / 2;
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} C${mx.toFixed(1)} ${y1.toFixed(1)} ${mx.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${color}" stroke-width="${Math.max(4, pillH * 0.13).toFixed(1)}" fill="none" stroke-linecap="round"/>`;
  };
  let paths = "";
  for (let c = 0; c < 2; c++) {
    const next = new Map(b.cols[c + 1].map((x) => [x.code, x]));
    const prev = new Set(b.cols[c].map((x) => x.code));
    const x1 = xs[c] + colW, x2 = xs[c + 1];
    for (const x of b.cols[c]) {
      const color = regionColor(regionOf(x.code), t);
      const to = next.get(x.code);
      paths += to ? curve(x1, yOf(x.rank), x2, yOf(to.rank), color) : curve(x1, yOf(x.rank), (x1 + x2) / 2 + 10, h + 30, color);
    }
    for (const x of b.cols[c + 1]) if (!prev.has(x.code)) paths += curve((x1 + x2) / 2 - 10, h + 30, x2, yOf(x.rank), regionColor(regionOf(x.code), t));
  }
  const ink = t.light ? "#111111" : "#0b0b0b";
  const regions = [...new Set(b.cols.flat().map((x) => regionOf(x.code)).filter(Boolean))].sort();
  return <div style={{ display: "flex", position: "relative", width: w, height: h }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
    <img src={svg(w, h, paths)} width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
    {b.years.map((y, c) => <div key={y} style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", left: xs[c], top: legH, width: colW, fontFamily: "Big Shoulders", fontWeight: 800, fontSize: headH * 0.62, lineHeight: 1, color: t.ink }}>
      <span>{String(y)}</span>
      <div style={{ display: "flex", width: 0, height: 0, marginTop: 4, borderLeft: `${headH * 0.16}px solid transparent`, borderRight: `${headH * 0.16}px solid transparent`, borderTop: `${headH * 0.18}px solid ${t.ink}` }} />
    </div>)}
    {b.cols.map((col, c) => col.map((x) => {
      const fill = regionColor(regionOf(x.code), t);
      return <div key={`${c}-${x.code}`} style={{ display: "flex", alignItems: "center", position: "absolute", left: xs[c], top: yOf(x.rank) - pillH / 2, width: colW, height: pillH }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: pillH, height: pillH, borderRadius: pillH, background: ink, color: "#fff", fontFamily: "Anton", fontSize: pillH * 0.56, flexShrink: 0, border: `2px solid ${t.light ? ink : "#ffffff55"}` }}>{x.rank}</div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-end", height: pillH * 0.86, flexGrow: 1, marginLeft: -pillH * 0.3, marginRight: -flagD * 0.45, paddingRight: flagD * 0.58, background: fill, color: "#fff", lineHeight: 1 }}>
          <span style={{ display: "flex", fontFamily: "Big Shoulders", fontWeight: 800, fontSize: pillH * 0.48 }}>{short(x.e.name, Math.floor((colW - pillH - flagD) / (pillH * 0.48 * 0.48)))}</span>
          <span style={{ display: "flex", fontSize: pillH * 0.3, fontWeight: 800, marginTop: 1 }}>{formatValue(r, x.value)}</span>
        </div>
        <Flag flag={x.e.flag} d={flagD} ring={ink} />
      </div>;
    }))}
    <div style={{ display: "flex", position: "absolute", right: 0, top: 0 }}><RegionLegend regions={regions} t={t} size={Math.round(Math.max(14, legH * 0.62))} /></div>
  </div>;
}

// ── tower: the long ranked bars with a large topic object ───────────────────────────────────────────────────────

/** Portrait-only alternative to the swarm and columns for score-like rankings: long enough lists to fill a tower. */
export const towerFits = (r: Ranking) => ranked(r).length >= 15 && ranked(r).slice(0, 30).every((x) => x.value > 0);

export function TowerArt({ r, w, h, t, s, hero }: { r: Ranking; w: number; h: number; t: Tone; s: Spec; hero: string }) {
  const all = ranked(r);
  // The tall poster is shown at about a third of its size on a phone (1080px into ~370px): at most 14 rows, so each name and
  // value is drawn at 30–34px and still reads at ~11px there. A longer list is the table's job, not the poster's.
  const n = Math.min(all.length, Math.max(10, Math.min(14, Math.floor(h / 56))));
  const e = all.slice(0, n);
  const rowH = h / (n + 1);
  const font = Math.min(34, Math.round(rowH * 0.62));
  const flagD = Math.round(rowH * 0.8);
  const nameW = Math.min(300, Math.max(...e.map((x) => x.name.length)) * font * 0.5 + 10);
  const valueW = Math.max(...e.map((x) => formatValue(r, x.value).length)) * font * 1.15 * 0.6 + 16;
  const barX = nameW + flagD + 14;
  const barMax = w - barX - valueW;
  const max = e[0].value;
  const len = (v: number) => Math.max(6, (v / max) * barMax);
  // The object sits low over the bars, clear of the names and of every value at the bars' ends.
  const shortest = len(e[n - 1].value);
  const heroD = Math.round(Math.min(h * 0.48, shortest * 0.85, 520));
  const bar = (i: number) => (i === 0 ? s.accent : `${t.light ? "#2b1d0e" : "#ffffff"}${i < 3 ? "55" : "30"}`);
  return <div style={{ display: "flex", position: "relative", width: w, height: h }}>
    <div style={{ display: "flex", position: "absolute", right: 0, top: 0, fontSize: 26, fontWeight: 600, color: t.muted }}>{`Top ${n} of ${all.length}`}</div>
    {e.map((x, i) => {
      const y = (i + 1) * rowH;
      return <div key={x.name} style={{ display: "flex", alignItems: "center", position: "absolute", left: 0, top: y, height: rowH, width: w }}>
        <span style={{ display: "flex", justifyContent: "flex-end", width: nameW, marginRight: 8, fontFamily: "Big Shoulders", fontWeight: 800, fontSize: font, color: i === 0 ? t.ink : t.muted, whiteSpace: "nowrap" }}>{short(x.name, Math.floor(nameW / (font * 0.5)))}</span>
        <Flag flag={x.flag} d={flagD} ring={t.light ? "#2b1d0e" : "#0b0b0b"} />
        <div style={{ display: "flex", height: Math.round(rowH * 0.74), width: len(x.value), marginLeft: 6, borderRadius: "0 4px 4px 0", backgroundImage: i === 0 ? `linear-gradient(90deg, ${s.accent}aa, ${s.accent})` : `linear-gradient(90deg, ${bar(i)}, ${bar(i)})` }} />
        <span style={{ display: "flex", marginLeft: 8, fontSize: i === 0 ? font * 1.15 : font * 0.9, fontWeight: 800, color: i === 0 ? s.accent : t.ink }}>{formatValue(r, x.value)}</span>
      </div>;
    })}
    <div style={{ display: "flex", position: "absolute", left: barX + 10 - heroD * 0.15, top: h - heroD * 1.05, width: heroD * 1.3, height: heroD * 1.3, borderRadius: heroD, backgroundImage: `radial-gradient(circle, ${t.bg} 0%, ${t.bg}ee 38%, ${t.bg}00 68%)` }} />
    {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
    <img src={hero} width={heroD} height={heroD} style={{ position: "absolute", left: barX + 10, top: h - heroD * 0.9 }} alt="" />
  </div>;
}

// ── pill list: the ranked list as region-coloured pills ─────────────────────────────────────────────────────────

/** Ranked rows: rank disc, name, a rounded pill as long as the value with a round flag at its end, the value.
 *  Pills take the entry's world region when the top rows span two or more regions (a categorical message: where the
 *  leaders come from); otherwise #1 takes the accent and the rest stay grey. */
export function PillList({ r, w, h, t, s, n = 10 }: { r: Ranking; w: number; h: number; t: Tone; s: Spec; n?: number }) {
  const e = ranked(r).slice(0, n);
  const regions = [...new Set(e.map((x) => regionOf(x.country)).filter(Boolean))].sort();
  const byRegion = e.every((x) => x.country) && regions.length >= 2;
  const legH = byRegion ? 30 : 0;
  const rowH = (h - legH) / e.length;
  const pillH = Math.round(Math.min(rowH * 0.74, 58));
  const font = Math.round(Math.min(26, Math.max(15, pillH * 0.62)));
  const flagD = Math.round(pillH * 0.92);
  const disc = pillH;
  const longest = Math.max(...e.map((x) => x.name.replace(/ — .*$/, "").length));
  const nameW = Math.min(w * 0.4, longest * font * 0.56 + 14);
  const valueW = Math.max(...e.map((x) => formatValue(r, x.value).length)) * font * 0.62 + 24;
  const barMax = w - disc - 12 - nameW - valueW;
  const max = e[0].value;
  const grey = t.light ? "#2b1d0e40" : "#ffffff3a";
  return <div style={{ display: "flex", flexDirection: "column", position: "relative", width: w, height: h }}>
    {byRegion && <div style={{ display: "flex", justifyContent: "flex-end", height: legH }}><RegionLegend regions={regions} t={t} size={16} /></div>}
    {e.map((x, i) => {
      const fill = byRegion ? regionColor(regionOf(x.country), t) : i === 0 ? s.accent : grey;
      return <div key={x.name} style={{ display: "flex", alignItems: "center", height: rowH }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: disc, height: disc, borderRadius: disc, marginRight: 12, flexShrink: 0, background: t.light ? "#111" : "#f4f4f4", color: t.light ? "#fff" : "#111", fontFamily: "Anton", fontSize: disc * 0.55 }}>{x.rank}</div>
        <span style={{ display: "flex", width: nameW, fontSize: font, fontWeight: i === 0 ? 800 : 600, color: i === 0 ? t.ink : t.muted, whiteSpace: "nowrap", overflow: "hidden" }}>{short(x.name.replace(/ — .*$/, ""), Math.floor(nameW / (font * 0.56)))}</span>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", width: Math.max(flagD + 8, (x.value / max) * barMax), height: pillH * 0.86, borderRadius: pillH, background: fill, paddingRight: 2 }}>
          {x.flag && <Flag flag={x.flag} d={flagD} ring={t.light ? "#111" : "#0b0b0b"} />}
        </div>
        <span style={{ display: "flex", marginLeft: 12, fontFamily: i === 0 ? "Anton" : "Inter", fontSize: i === 0 ? font * 1.25 : font, fontWeight: 800, color: i === 0 ? (byRegion ? t.ink : s.accent) : t.ink }}>{formatValue(r, x.value)}</span>
      </div>;
    })}
  </div>;
}

// ── skyline: buildings drawn as their own silhouettes ───────────────────────────────────────────────────────────

/** Each building as a tower whose spire tip stands at its height (one scale from the ground line), lit windows,
 *  a night sky on dark tones. Three silhouettes (setback, taper, crown) alternate so the row reads as a skyline. */
export function SkylineArt({ r, w, h, t, s }: { r: Ranking; w: number; h: number; t: Tone; s: Spec }) {
  const e = ranked(r).slice(0, 10);
  const max = e[0].value;
  const ground = h - 62, topPad = 44, H = ground - topPad;
  const slot = w / e.length, bw = Math.min(slot * 0.56, 70);
  const shape = (i: number, x0: number, tip: number) => {
    const x1 = x0 + bw, cx = x0 + bw / 2, hh = ground - tip;
    const y = (f: number) => (ground - hh * f).toFixed(1);
    const pts = i % 3 === 0
      ? [[x0, ground], [x0, y(0.62)], [x0 + bw * 0.12, y(0.62)], [x0 + bw * 0.12, y(0.8)], [x0 + bw * 0.28, y(0.8)], [x0 + bw * 0.28, y(0.9)], [cx - 2, y(0.9)], [cx, tip], [cx + 2, y(0.9)], [x1 - bw * 0.28, y(0.9)], [x1 - bw * 0.28, y(0.8)], [x1 - bw * 0.12, y(0.8)], [x1 - bw * 0.12, y(0.62)], [x1, y(0.62)], [x1, ground]]
      : i % 3 === 1
        ? [[x0, ground], [x0 + bw * 0.08, y(0.7)], [x0 + bw * 0.3, y(0.93)], [cx - 1.5, y(0.93)], [cx, tip], [cx + 1.5, y(0.93)], [x1 - bw * 0.3, y(0.93)], [x1 - bw * 0.08, y(0.7)], [x1, ground]]
        : [[x0, ground], [x0, y(0.84)], [x0 + bw * 0.2, y(0.88)], [x0 + bw * 0.2, y(0.95)], [cx - 1.5, y(0.95)], [cx, tip], [cx + 1.5, y(0.95)], [x1 - bw * 0.2, y(0.95)], [x1 - bw * 0.2, y(0.88)], [x1, y(0.84)], [x1, ground]];
    return pts.map(([a, b]) => `${a},${b}`).join(" ");
  };
  const stars = t.light ? "" : Array.from({ length: 70 }, (_, i) => {
    const sx = ((i * 7919) % 997) / 997 * w, sy = ((i * 104729) % 991) / 991 * (H * 0.55) + 4;
    return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${i % 5 === 0 ? 1.6 : 1}" fill="#ffffff" opacity="${i % 3 === 0 ? 0.55 : 0.3}"/>`;
  }).join("");
  const win = `<defs><pattern id="win" width="8" height="11" patternUnits="userSpaceOnUse"><rect x="2" y="2" width="3.4" height="5" fill="#fff6c8" opacity="0.5"/></pattern></defs>`;
  const towers = e.map((x, i) => {
    const x0 = i * slot + (slot - bw) / 2, tip = ground - (x.value / max) * H;
    const pts = shape(i, x0, tip);
    const fill = i === 0 ? s.accent : `${t.light ? "#2b1d0e" : "#ffffff"}${i < 3 ? "4a" : "33"}`;
    return `<polygon points="${pts}" fill="${fill}"/><polygon points="${pts}" fill="url(#win)" opacity="${i === 0 ? 0.6 : 0.8}"/>`;
  }).join("");
  const groundLine = `<rect x="0" y="${ground}" width="${w}" height="3" fill="${t.muted}"/>`;
  return <div style={{ display: "flex", position: "relative", width: w, height: h }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
    <img src={svg(w, h, win + stars + towers + groundLine)} width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
    {e.map((x, i) => {
      const cx = i * slot + slot / 2, tip = ground - (x.value / max) * H;
      return <div key={x.name} style={{ display: "flex" }}>
        <div style={{ display: "flex", position: "absolute", left: cx - slot / 2, top: tip - 34, width: slot, justifyContent: "center", fontFamily: i === 0 ? "Anton" : "Inter", fontSize: i === 0 ? 26 : 17, fontWeight: 800, color: i === 0 ? s.accent : t.ink }}>{formatValue(r, x.value)}</div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", left: cx - slot / 2 + 2, top: ground + 8, width: slot - 4, fontSize: 14, fontWeight: 600, lineHeight: 1.15, color: i === 0 ? t.ink : t.muted, textAlign: "center" }}>
          <span style={{ display: "flex" }}>{x.flag}</span>
          <span style={{ display: "flex", justifyContent: "center", textAlign: "center" }}>{short(x.name.replace(/ — .*$/, ""), 24)}</span>
        </div>
      </div>;
    })}
  </div>;
}

// ── rings: shares of a whole, one dial per entry ────────────────────────────────────────────────────────────────

/** For percentages of a population (0–100): each entry a ring whose arc is its share, the round flag inside. */
export function RingsArt({ r, w, h, t, s }: { r: Ranking; w: number; h: number; t: Tone; s: Spec }) {
  const e = ranked(r).slice(0, 10);
  const cols = e.length <= 5 ? e.length : Math.ceil(e.length / 2), rows = Math.ceil(e.length / cols);
  const cw = w / cols, ch = h / rows;
  const R = Math.min(cw * 0.36, (ch - 64) * 0.42);
  const sw = R * 0.24;
  const C = 2 * Math.PI * R;
  const body = e.map((x, i) => {
    const cx = (i % cols) * cw + cw / 2, cy = Math.floor(i / cols) * ch + R + sw;
    const arc = Math.max(0, Math.min(100, x.value)) / 100 * C;
    return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${R.toFixed(1)}" fill="none" stroke="${t.light ? "#2b1d0e" : "#ffffff"}1c" stroke-width="${sw.toFixed(1)}"/>` +
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${R.toFixed(1)}" fill="none" stroke="${i === 0 ? s.accent : s.accent + "99"}" stroke-width="${sw.toFixed(1)}" stroke-dasharray="${arc.toFixed(1)} ${C.toFixed(1)}" stroke-linecap="${arc > 0 && arc < C - 1 ? "round" : "butt"}" transform="rotate(-90 ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`;
  }).join("");
  return <div style={{ display: "flex", position: "relative", width: w, height: h }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
    <img src={svg(w, h, body)} width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
    {e.map((x, i) => {
      const cx = (i % cols) * cw + cw / 2, cy = Math.floor(i / cols) * ch + R + sw;
      return <div key={x.name} style={{ display: "flex" }}>
        <div style={{ display: "flex", position: "absolute", left: cx - R * 0.55, top: cy - R * 0.55 }}><Flag flag={x.flag} d={Math.round(R * 1.1)} ring={t.light ? "#2b1d0e" : "#0b0b0b"} /></div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", left: cx - cw / 2, top: cy + R + sw * 0.6 + 4, width: cw, lineHeight: 1.1 }}>
          <span style={{ display: "flex", fontFamily: "Anton", fontSize: Math.min(34, R * 0.5), color: i === 0 ? s.accent : t.ink }}>{formatValue(r, x.value)}</span>
          <span style={{ display: "flex", fontSize: Math.min(21, R * 0.42), fontWeight: 600, color: i === 0 ? t.ink : t.muted }}>{short(x.name, 18)}</span>
        </div>
      </div>;
    })}
  </div>;
}

// ── podium: the three medal places, then the rest ───────────────────────────────────────────────────────────────

/** Close scores where the order is the story: steps for places 1–3 (step height shows the place, not the value; the
 *  value is written), round flags standing on them, places 4–10 as a compact list. */
export function PodiumArt({ r, w, h, t, s }: { r: Ranking; w: number; h: number; t: Tone; s: Spec }) {
  const e = ranked(r).slice(0, 10);
  const top = e.slice(0, 3), rest = e.slice(3);
  const tall = h > w * 0.75;
  const pw = tall ? w : w * 0.56, ph = tall ? h * 0.6 : h;
  const stepW = pw / 3;
  const stepH = [ph * 0.42, ph * 0.31, ph * 0.22];
  const order = [1, 0, 2].filter((i) => top[i]);
  const flagD = Math.round(Math.min(stepW * 0.46, ph * 0.22));
  const medal = [s.accent, t.light ? "#9aa3ad" : "#c9d1d9", t.light ? "#b0703a" : "#d08b4f"];
  const listX = tall ? 0 : pw + 30, listY = tall ? ph + 18 : 0;
  const listW = tall ? w : w - pw - 30, listH = tall ? h - ph - 18 : h;
  const perCol = tall ? Math.ceil(rest.length / 2) : rest.length;
  const rowH = listH / Math.max(1, perCol);
  return <div style={{ display: "flex", position: "relative", width: w, height: h }}>
    {order.map((i, k) => {
      const x = top[i], x0 = k * stepW, sh = stepH[i];
      return <div key={x.name} style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", left: x0, top: ph - sh - flagD - 74, width: stepW }}>
        <Flag flag={x.flag} d={flagD} ring={medal[i]} />
        <span style={{ display: "flex", marginTop: 6, fontSize: Math.min(26, stepW * 0.11), fontWeight: 800, color: t.ink }}>{short(x.name, 16)}</span>
        <span style={{ display: "flex", fontSize: Math.min(22, stepW * 0.09), fontWeight: 600, color: t.muted }}>{formatValue(r, x.value)}</span>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "center", width: stepW - 10, height: sh, marginTop: 8, borderRadius: "10px 10px 0 0", background: medal[i], color: t.light ? "#fff" : "#111", fontFamily: "Anton", fontSize: Math.min(sh * 0.62, stepW * 0.5), lineHeight: 1.2 }}>{x.rank}</div>
      </div>;
    })}
    {rest.map((x, i) => {
      const col = Math.floor(i / perCol), row = i % perCol;
      const cw = tall ? listW / 2 : listW;
      return <div key={x.name} style={{ display: "flex", alignItems: "center", position: "absolute", left: listX + col * cw, top: listY + row * rowH, width: cw - 10, height: rowH, borderBottom: `1px solid ${t.track}` }}>
        <span style={{ display: "flex", width: 44, fontFamily: "Anton", fontSize: Math.min(30, rowH * 0.6), color: t.muted }}>{x.rank}</span>
        <Flag flag={x.flag} d={Math.round(Math.min(34, rowH * 0.62))} ring={t.light ? "#2b1d0e" : "#0b0b0b"} />
        <span style={{ display: "flex", marginLeft: 10, fontSize: Math.min(22, rowH * 0.42), fontWeight: 600, color: t.ink }}>{short(x.name, 18)}</span>
        <span style={{ display: "flex", marginLeft: "auto", fontSize: Math.min(22, rowH * 0.42), fontWeight: 800, color: t.ink }}>{formatValue(r, x.value)}</span>
      </div>;
    })}
  </div>;
}

// ── diverging tower: the top and the bottom of a list that crosses zero ─────────────────────────────────────────

export function DivergingTowerArt({ r, w, h, t, s, hero }: { r: Ranking; w: number; h: number; t: Tone; s: Spec; hero: string }) {
  const all = ranked(r);
  const k = 13, m = Math.min(6, all.filter((x) => x.value < 0).length || 4);
  const head = all.slice(0, k), tail = all.slice(-m);
  const rows = k + m + 1;
  const rowH = h / (rows + 1);
  const font = Math.min(24, Math.round(rowH * 0.6));
  const flagD = Math.round(rowH * 0.8);
  const nameW = Math.min(230, Math.max(...[...head, ...tail].map((x) => x.name.length)) * font * 0.5 + 10);
  const valueW = 92;
  const x0 = nameW + flagD + 14, span = w - x0 - valueW;
  const lo = Math.min(0, ...tail.map((x) => x.value)), hi = Math.max(0, head[0].value);
  const X = (v: number) => x0 + ((v - lo) / (hi - lo)) * span;
  const neg = t.light ? "#c0392b" : "#ff6b6b";
  const rowsOut = [...head.map((x) => ({ x })), { gap: all.length - k - m }, ...tail.map((x) => ({ x }))] as ({ x: RankedEntry } | { gap: number })[];
  // The object stands in the empty right-hand side of the bottom rows (their bars run left of zero).
  const heroD = Math.round(Math.min(h * 0.42, w - X(0) - valueW - 20, 440));
  return <div style={{ display: "flex", position: "relative", width: w, height: h }}>
    <div style={{ display: "flex", position: "absolute", left: X(0) - 1, top: rowH * 0.6, width: 2, height: h - rowH * 0.6, background: t.ink }} />
    <div style={{ display: "flex", position: "absolute", left: X(0) + 6, top: 0, fontSize: 16, color: t.muted }}>{`0 · top ${k} and bottom ${m} of ${all.length}`}</div>
    {rowsOut.map((row, i) => {
      const y = (i + 1) * rowH;
      if ("gap" in row) return <div key="gap" style={{ display: "flex", position: "absolute", left: 0, top: y, height: rowH, width: w, alignItems: "center", fontSize: font * 0.8, color: t.muted }}>
        <span style={{ display: "flex", justifyContent: "flex-end", width: nameW + flagD + 8 }}>{`· · ·  ${row.gap} more  · · ·`}</span>
      </div>;
      const { x } = row;
      const isNeg = x.value < 0;
      const a = X(Math.min(0, x.value)), b = X(Math.max(0, x.value));
      const first = x === all[0], last = x === all[all.length - 1];
      return <div key={x.name} style={{ display: "flex", position: "absolute", left: 0, top: y, height: rowH, width: w, alignItems: "center" }}>
        <span style={{ display: "flex", justifyContent: "flex-end", width: nameW, marginRight: 8, fontFamily: "Big Shoulders", fontWeight: 800, fontSize: font, color: first || last ? t.ink : t.muted, whiteSpace: "nowrap" }}>{short(x.name, Math.floor(nameW / (font * 0.5)))}</span>
        <Flag flag={x.flag} d={flagD} ring={t.light ? "#2b1d0e" : "#0b0b0b"} />
        <div style={{ display: "flex", position: "absolute", left: a, width: Math.max(3, b - a), height: Math.round(rowH * 0.7), borderRadius: isNeg ? "4px 0 0 4px" : "0 4px 4px 0", background: isNeg ? neg + (last ? "" : "bb") : s.accent + (first ? "" : "88") }} />
        <span style={{ display: "flex", position: "absolute", left: isNeg ? X(0) + 8 : b + 8, fontSize: first || last ? font * 1.05 : font * 0.88, fontWeight: 800, color: isNeg ? neg : first ? s.accent : t.ink }}>{formatValue(r, x.value)}</span>
      </div>;
    })}
    {heroD >= 160 && <>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
      <img src={hero} width={heroD} height={heroD} style={{ position: "absolute", left: w - heroD, top: h - heroD * 1.02 }} alt="" />
    </>}
  </div>;
}
