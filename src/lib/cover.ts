import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { countryCoords } from "./data";
import { ranked } from "./format";
import type { Ranking } from "./types";
import { isAdditive, pickViz } from "./viz";

// Decorative cover art for ranking cards, drawn from the ranking's own numbers so every card gets
// a picture that fits what it measures: a dot map for country rates, a treemap for shares of a total,
// a histogram for distributions, bars for short lists, and so on. Category colours + the topic icon.

const W = 640;
const H = 240;

type Theme = { from: string; to: string; accent: string; ink: string };

/** Dark, saturated backdrop per category with one accent colour for the data marks. */
const THEMES: Record<string, Theme> = {
  economy: { from: "#0c3527", to: "#1c6b47", accent: "#f4c95d", ink: "#d9f2e4" },
  markets: { from: "#0a1c36", to: "#1d4f8f", accent: "#4fe0ae", ink: "#d6e6fb" },
  education: { from: "#2e1650", to: "#6a3ea3", accent: "#ffd166", ink: "#eadcff" },
  tech: { from: "#06273a", to: "#0e6b7c", accent: "#62e8ff", ink: "#d2f5fb" },
  ai: { from: "#150d2e", to: "#3b2a80", accent: "#c8a2ff", ink: "#e4dcff" },
  society: { from: "#47191a", to: "#a5452b", accent: "#ffd29c", ink: "#ffe7dc" },
  entertainment: { from: "#2a0a1e", to: "#8c1b4c", accent: "#ff93b6", ink: "#ffe0ea" },
  everyday: { from: "#1f3a34", to: "#3f7f6d", accent: "#fff0b8", ink: "#e2f4ee" },
  energy: { from: "#2a1804", to: "#8e4c0a", accent: "#ffb648", ink: "#ffeacc" },
  world: { from: "#0c1a2a", to: "#2c4c6e", accent: "#9fd3ff", ink: "#e1ecf8" },
};
const DEFAULT_THEME = THEMES.world;

const r1 = (n: number) => Math.round(n * 10) / 10;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Stable 0–1 pseudo-random from a string, so jitter and pattern placement never change between builds. */
function seeded(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Values ordered best → worst, as the ranking reads. */
const bestFirst = (r: Ranking) => ranked(r).map((e) => e.value);

// Each motif draws in the area left of the icon: x 28…(W-150), baseline at H-28.
const LEFT = 28;
const RIGHT = W - 170;
const TOP = 34;
const BASE = H - 30;

function bars(r: Ranking, t: Theme) {
  const vs = bestFirst(r).slice(0, 12);
  const asc = r.order === "asc";
  const pos = vs.map((v) => Math.abs(v));
  const max = Math.max(...pos) || 1;
  const min = Math.min(...pos);
  // For "lower is better" lists, draw the leader tallest so the picture still reads as a podium-down shape.
  // Totals start from zero; scores and rates (close together, e.g. 89.5 vs 88.5) stretch their range so the bars differ visibly.
  const spread = (v: number) => max > min ? (v - min) / (max - min) : 1;
  const heights = pos.map((v) => asc ? 0.25 + 0.75 * (1 - spread(v)) : isAdditive(r) ? 0.12 + 0.88 * v / max : 0.3 + 0.7 * spread(v));
  const gap = 8;
  const bw = (RIGHT - LEFT - gap * (vs.length - 1)) / Math.max(vs.length, 1);
  return heights.map((h, i) => {
    const bh = (BASE - TOP) * h;
    return `<rect x="${r1(LEFT + i * (bw + gap))}" y="${r1(BASE - bh)}" width="${r1(bw)}" height="${r1(bh)}" rx="3" fill="${i < 3 ? t.accent : t.ink}" fill-opacity="${i < 3 ? 1 - i * 0.18 : 0.32}"/>`;
  }).join("");
}

function podium(r: Ranking, t: Theme) {
  const top = bestFirst(r).slice(0, 3);
  if (top.length < 3) return bars(r, t);
  const cx = (LEFT + RIGHT) / 2;
  const w = 104;
  const steps = [
    { x: cx - w / 2, h: 150, o: 1 },
    { x: cx - w * 1.5 - 8, h: 104, o: 0.72 },
    { x: cx + w / 2 + 8, h: 72, o: 0.52 },
  ];
  return steps.map((s, i) =>
    `<rect x="${r1(s.x)}" y="${BASE - s.h}" width="${w}" height="${s.h}" rx="4" fill="${t.accent}" fill-opacity="${s.o}"/>` +
    `<text x="${r1(s.x + w / 2)}" y="${BASE - s.h + 44}" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="36" fill="${t.from}" fill-opacity=".85">${i + 1}</text>`,
  ).join("");
}

/** Slice-and-dice treemap of the largest shares; the rest of the total as one muted block. */
function treemap(r: Ranking, t: Theme) {
  const vs = bestFirst(r).filter((v) => v > 0).sort((a, b) => b - a);
  const total = vs.reduce((s, v) => s + v, 0) || 1;
  const parts = vs.slice(0, 7).map((v) => v / total);
  const rest = 1 - parts.reduce((s, v) => s + v, 0);
  if (rest > 0.01) parts.push(rest);
  const out: string[] = [];
  let x = LEFT, y = TOP, w = RIGHT - LEFT, h = BASE - TOP, left = 1;
  parts.forEach((p, i) => {
    const last = i === parts.length - 1;
    const share = last ? 1 : p / left;
    const horizontal = w >= h;
    const pw = horizontal ? w * share : w;
    const ph = horizontal ? h : h * share;
    const muted = last && rest > 0.01;
    out.push(`<rect x="${r1(x + 2)}" y="${r1(y + 2)}" width="${r1(Math.max(pw - 4, 1))}" height="${r1(Math.max(ph - 4, 1))}" rx="3" fill="${muted ? t.ink : t.accent}" fill-opacity="${muted ? 0.18 : Math.max(1 - i * 0.13, 0.3)}"/>`);
    if (horizontal) { x += pw; w -= pw; } else { y += ph; h -= ph; }
    left -= p;
  });
  return out.join("");
}

/** 10×N waffle: one square per percent, the top three holders in the accent. */
function waffle(r: Ranking, t: Theme) {
  const vs = bestFirst(r).filter((v) => v > 0).sort((a, b) => b - a);
  const total = vs.reduce((s, v) => s + v, 0) || 1;
  const counts = vs.slice(0, 3).map((v) => Math.round(v / total * 100));
  const cols = 20, rows = 5, size = 18, gap = 4;
  const out: string[] = [];
  let holder = 0, used = 0;
  for (let c = 0; c < cols; c++) for (let row = 0; row < rows; row++) {
    while (holder < counts.length && used >= counts[holder]) { holder++; used = 0; }
    const own = holder < counts.length;
    out.push(`<rect x="${LEFT + c * (size + gap)}" y="${TOP + 22 + row * (size + gap)}" width="${size}" height="${size}" rx="3" fill="${own ? t.accent : t.ink}" fill-opacity="${own ? 1 - holder * 0.28 : 0.2}"/>`);
    if (own) used++;
  }
  return out.join("");
}

/** Histogram of where every entry falls (16 bands), as a soft area with columns. */
function histogram(r: Ranking, t: Theme) {
  const vs = r.items.map((i) => i.value).filter(Number.isFinite);
  const lo = Math.min(...vs), hi = Math.max(...vs);
  const bins = new Array(16).fill(0);
  for (const v of vs) bins[Math.min(15, Math.floor((v - lo) / ((hi - lo) || 1) * 16))]++;
  const max = Math.max(...bins) || 1;
  const bw = (RIGHT - LEFT) / bins.length;
  const best = r.order === "asc" ? 0 : bins.length - 1;
  return bins.map((b, i) => {
    const bh = b ? 6 + (BASE - TOP - 6) * b / max : 2;
    return `<rect x="${r1(LEFT + i * bw + 2)}" y="${r1(BASE - bh)}" width="${r1(bw - 4)}" height="${r1(bh)}" rx="2" fill="${i === best || Math.abs(i - best) === 1 ? t.accent : t.ink}" fill-opacity="${i === best || Math.abs(i - best) === 1 ? 0.95 : 0.35}"/>`;
  }).join("");
}

/** Every entry as a dot on one number line, jittered vertically (a beeswarm-ish strip). */
function strip(r: Ranking, t: Theme) {
  const vs = r.items.map((i) => i.value).filter(Number.isFinite);
  // Heavily skewed positives (GDP per person, elevations) spread out on a log line instead of piling up at one end.
  const log = Math.min(...vs) > 0 && Math.max(...vs) / Math.min(...vs) > 20;
  const f = (v: number) => log ? Math.log(v) : v;
  const lo = Math.min(...vs.map(f)), hi = Math.max(...vs.map(f));
  const rand = seeded(r.id);
  const order = bestFirst(r);
  const top = new Set(order.slice(0, 3));
  const mid = (TOP + BASE) / 2;
  const dots = vs.slice(0, 220).map((v) => {
    const x = LEFT + (RIGHT - LEFT) * (f(v) - lo) / ((hi - lo) || 1);
    const y = mid + (rand() - 0.5) * (BASE - TOP - 30);
    const hot = top.has(v);
    return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${hot ? 9 : 5}" fill="${hot ? t.accent : t.ink}" fill-opacity="${hot ? 1 : 0.4}"/>`;
  });
  return `<line x1="${LEFT}" x2="${RIGHT}" y1="${mid}" y2="${mid}" stroke="${t.ink}" stroke-opacity=".25" stroke-width="2"/>` + dots.join("");
}

/** Bars on both sides of zero, sampled across the whole list. */
function diverging(r: Ranking, t: Theme) {
  const all = bestFirst(r);
  const n = Math.min(14, all.length);
  const vs = Array.from({ length: n }, (_, i) => all[Math.round(i * (all.length - 1) / Math.max(n - 1, 1))]);
  const max = Math.max(...vs.map(Math.abs)) || 1;
  const zero = (TOP + BASE) / 2;
  const half = (BASE - TOP) / 2;
  const gap = 6;
  const bw = (RIGHT - LEFT - gap * (n - 1)) / n;
  return `<line x1="${LEFT}" x2="${RIGHT}" y1="${zero}" y2="${zero}" stroke="${t.ink}" stroke-opacity=".4" stroke-width="2"/>` + vs.map((v, i) => {
    const h = Math.max(half * Math.abs(v) / max, 2);
    return `<rect x="${r1(LEFT + i * (bw + gap))}" y="${r1(v >= 0 ? zero - h : zero)}" width="${r1(bw)}" height="${r1(h)}" rx="2" fill="${v >= 0 ? t.accent : t.ink}" fill-opacity="${v >= 0 ? 0.95 : 0.45}"/>`;
  }).join("");
}

// Equirectangular placement of country centre points over the full cover width (Antarctica cropped).
const mapX = (lng: number) => 20 + (lng + 170) / 360 * (W - 40);
const mapY = (lat: number) => 14 + (80 - lat) / 140 * (H - 28);

let landDots: string | undefined;
/** Faint dot for every country centre, so a sparse ranking still sits on a recognisable world. */
function land(t: Theme) {
  landDots ??= (JSON.parse(readFileSync(path.join(process.cwd(), "data", "countries.json"), "utf8")) as { lat: number; lng: number }[])
    .filter((c) => c.lat > -60)
    .map((c) => `<circle cx="${r1(mapX(c.lng))}" cy="${r1(mapY(c.lat))}" r="3"/>`).join("");
  return `<g fill="${t.ink}" fill-opacity=".12">${landDots}</g>`;
}

/** Dot map: one dot per country, shaded by rank; the top three ringed in the accent. `sized` scales dots by entry count instead. */
function dotMap(r: Ranking, t: Theme, sized = false) {
  const list = ranked(r);
  const out: string[] = [land(t)];
  if (sized) {
    const counts = new Map<string, number>();
    for (const e of list) if (e.country) counts.set(e.country, (counts.get(e.country) ?? 0) + 1);
    const max = Math.max(...counts.values(), 1);
    const ordered = [...counts].sort((a, b) => b[1] - a[1]);
    ordered.forEach(([code, c], i) => {
      const p = countryCoords(code);
      if (!p) return;
      out.push(`<circle cx="${r1(mapX(p.lng))}" cy="${r1(mapY(p.lat))}" r="${r1(5 + 26 * Math.sqrt(c / max))}" fill="${i < 3 ? t.accent : t.ink}" fill-opacity="${i < 3 ? 0.85 : 0.35}"/>`);
    });
    return out.join("");
  }
  const n = list.length || 1;
  const hot: string[] = [];
  list.forEach((e, i) => {
    const p = e.country ? countryCoords(e.country) : undefined;
    if (!p) return;
    const x = r1(mapX(p.lng)), y = r1(mapY(p.lat));
    if (i < 3) hot.push(`<circle cx="${x}" cy="${y}" r="13" fill="${t.accent}" fill-opacity=".28"/><circle cx="${x}" cy="${y}" r="7" fill="${t.accent}"/>`);
    else out.push(`<circle cx="${x}" cy="${y}" r="5" fill="${t.ink}" fill-opacity="${r1(0.15 + 0.6 * (1 - i / n))}"/>`);
  });
  return out.join("") + hot.join("");
}

/** Subtle background texture so even sparse motifs feel like an illustration, not an empty box. */
function texture(r: Ranking, t: Theme) {
  const rand = seeded(`${r.id}:bg`);
  const rings = Array.from({ length: 3 }, (_, i) =>
    `<circle cx="${r1(W * (0.15 + rand() * 0.7))}" cy="${r1(H * rand())}" r="${r1(60 + rand() * 120)}" fill="none" stroke="${t.ink}" stroke-opacity="${0.05 + i * 0.015}" stroke-width="${18 + i * 6}"/>`,
  ).join("");
  const grid = Array.from({ length: 5 }, (_, i) => `<line x1="0" x2="${W}" y1="${TOP + i * (BASE - TOP) / 4}" y2="${TOP + i * (BASE - TOP) / 4}" stroke="${t.ink}" stroke-opacity=".06"/>`).join("");
  return rings + grid;
}

/** Self-contained SVG cover for one ranking card. */
export function rankingCoverSvg(r: Ranking): string {
  const t = THEMES[r.category] ?? DEFAULT_THEME;
  const kind = r.items.length >= 3 ? pickViz(r) : null;
  const motif =
    kind === "map" ? dotMap(r, t)
    : kind === "bubbles" ? dotMap(r, t, true)
    : kind === "treemap" || kind === "regions" ? treemap(r, t)
    : kind === "waffle" ? waffle(r, t)
    : kind === "histogram" ? histogram(r, t)
    : kind === "strip" || kind === "dots" || kind === "scatter" ? strip(r, t)
    : kind === "diverging" ? diverging(r, t)
    : kind === "podium" ? podium(r, t)
    : bars(r, t);
  const full = kind === "map" || kind === "bubbles";
  const icon = esc(r.icon || "📊");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.from}"/><stop offset="1" stop-color="${t.to}"/></linearGradient>` +
    `<radialGradient id="glow" cx=".85" cy=".5" r=".45"><stop offset="0" stop-color="${t.accent}" stop-opacity=".35"/><stop offset="1" stop-color="${t.accent}" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/>${texture(r, t)}<rect width="${W}" height="${H}" fill="url(#glow)"/>` +
    `<g>${motif}</g>` +
    `<text x="${full ? W - 70 : W - 82}" y="${full ? H - 34 : H / 2 + 34}" text-anchor="middle" font-size="${full ? 64 : 96}" font-family="'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif">${icon}</text>` +
    `</svg>`;
}
