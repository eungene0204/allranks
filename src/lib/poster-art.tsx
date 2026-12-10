import "server-only";
import { countryCoords } from "./data";
import { formatValue, ranked } from "./format";
import { placeLabels } from "./labels";
import { mapShapes, MAP_H, MAP_W, projectPoint } from "./map";
import { barList, BarListView, displayName, listLayout } from "./poster-bars";
import { Flag, PillList, PodiumArt, regionColor, RegionLegend, regionOf, RingsArt, SkylineArt } from "./poster-feature";
import type { Spec, Tone } from "./poster-spec";
import { medianOf, ORDINAL_UNIT, rankingStory, storyFocus } from "./story";
import { squarify } from "./treemap";
import type { RankedEntry, Ranking } from "./types";
import { pickViz } from "./viz";
import { isCountryList } from "./entity";

// The main graphic of a poster, chosen by what the numbers are (the same reading as the page's pickViz in viz.ts and
// the ranking-viz skill), so every poster is a chart of its own kind rather than one bar list for all:
//   mosaic     additive totals (GDP, population, billionaires)  → squarified tiles, area = share of the listed total
//   map        shares and rates by country                      → world map in five value classes, leaders labelled
//   swarm      scores, levels, per-person figures               → every entry as a dot on one value line
//   diverging  values on both sides of zero                     → the swarm around a zero line, gains and losses in two colours
//   bubbles    things that sit in countries (cities, companies) → packed circles, area = value
//   type       pure rank orders (QS, websites)                  → typographic list with large numerals
//   hero       a short list led by a clear winner               → the winner's figure as the headline number
//   columns    short lists of quantities                        → columns from zero
//   list       long names or anything else                      → the ranked bar list (poster-bars.tsx)
// Shapes are drawn as one SVG; every word and number is a positioned label in the poster's fonts. Values come from
// formatValue() over the ranking's own rows; areas, lengths and positions are proportional to them.

export type ArtKind = "mosaic" | "map" | "swarm" | "diverging" | "bubbles" | "type" | "hero" | "columns" | "rings" | "podium" | "skyline" | "list";

/** Exceptions where the topic has a better picture than the data rule (tallest buildings read as a skyline). */
const ART_OVERRIDES: Record<string, ArtKind> = {
  "tallest-buildings": "skyline",
};

const isOrdinal = (r: Ranking) => r.unit === "Rank" || ORDINAL_UNIT.test(r.unit);

export function artKind(r: Ranking): ArtKind {
  if (ART_OVERRIDES[r.id]) return ART_OVERRIDES[r.id];
  if (isOrdinal(r) || r.entityType === "product") return "type";
  const e = ranked(r);
  if (e.length < 3) return "list";
  const positive = e.every((x) => x.value > 0);
  const longNames = e.slice(0, 10).some((x) => displayName({ ...x, formatted: "", pct: null, hl: false }).length > 22);
  switch (pickViz(r)) {
    case "map": return isCountryList(r) ? "map" : "swarm";
    case "treemap": case "regions": case "waffle": return positive ? "mosaic" : "list";
    case "strip": case "histogram": case "dots": case "scatter":
      if (e.length >= 12) return "swarm";
      return shortKind(r, e);
    case "diverging": return "diverging";
    case "bubbles": return positive && !longNames ? "bubbles" : "list";
    case "podium": return positive ? "hero" : "list";
    default: return r.entityType || longNames || e.length < 5 ? "list" : e.length < 12 ? shortKind(r, e) : "columns";
  }
}

export const ART_KINDS: ArtKind[] = ["mosaic", "map", "swarm", "diverging", "bubbles", "type", "hero", "columns", "rings", "podium", "skyline", "list"];

/** Every chart that reads truthfully for this ranking's data, best first (artKind's pick leads). A card list chooses
 *  among them (planArtKinds), so rankings of the same kind side by side (two score lists) get different charts.
 *  Each alternative keeps the renderer's own constraints: a map only for country lists, columns and podiums only for
 *  positive values with short names and short figures, areas only for additive positive totals, and negative values
 *  only on the diverging swarm or the bar list. */
export function artKinds(r: Ranking): ArtKind[] {
  const first = artKind(r);
  const e = ranked(r);
  if (e.length < 3 || first === "skyline") return [first];
  const positive = e.every((x) => x.value > 0);
  const longNames = e.slice(0, 10).some((x) => displayName({ ...x, formatted: "", pct: null, hl: false }).length > 22);
  const wide = e.slice(0, 5).some((x) => formatValue(r, x.value).length > 8);
  const countries = isCountryList(r) && e.every((x) => x.country);
  const columns = positive && !longNames && !wide ? ["columns" as const] : [];
  const podium = positive && countries && !wide ? ["podium" as const] : [];
  const alts: Record<ArtKind, ArtKind[]> = {
    swarm: [...(countries ? ["map" as const] : []), "list", ...podium, ...columns],
    map: [...(e.length >= 12 ? ["swarm" as const] : []), "list", ...columns],
    mosaic: [...(positive && !longNames ? ["bubbles" as const] : []), "list", ...columns],
    bubbles: ["mosaic", "list", ...columns],
    diverging: ["list"],
    type: ["list"],
    hero: [...columns, "list"],
    rings: [...columns, "list"],
    podium: [...columns, "list"],
    columns: ["list", ...podium],
    list: [...(!isOrdinal(r) && !longNames && e.length >= 12 && positive ? ["swarm" as const] : []), ...columns],
    skyline: [],
  };
  return [...new Set([first, ...alts[first]])];
}

/** Chart for each card of a list, in display order: every card keeps a chart its data allows (artKinds), and a card
 *  avoids the charts of the two cards before it and the charts used most so far, so a list never reads as one chart. */
export function planArtKinds(rankings: Ranking[]): Map<string, ArtKind> {
  const out = new Map<string, ArtKind>();
  const count = new Map<ArtKind, number>();
  const recent: ArtKind[] = [];
  for (const r of rankings) {
    const options = artKinds(r);
    const score = (k: ArtKind, i: number) => (recent.includes(k) ? 100 : 0) + (count.get(k) ?? 0) + i * 0.6;
    const kind = options.reduce((best, k, i) => (score(k, i) < score(best, options.indexOf(best)) ? k : best), options[0]);
    out.set(r.id, kind);
    count.set(kind, (count.get(kind) ?? 0) + 1);
    recent.unshift(kind);
    recent.length = Math.min(recent.length, 2);
  }
  return out;
}

/** The chart a poster URL asks for (?g=), when this ranking's data allows it; else the ranking's own pick. */
export function resolveArtKind(r: Ranking, requested?: string | null): ArtKind {
  const options = artKinds(r);
  return requested && options.includes(requested as ArtKind) ? (requested as ArtKind) : options[0];
}

/** Short lists: shares of a population read as dials; close scores where the order matters stand on a podium. */
const shortKind = (r: Ranking, e: RankedEntry[]): ArtKind =>
  /^%/.test(r.unit) && e.every((x) => x.value >= 0 && x.value <= 100) ? "rings" : e.length >= 3 && e.every((x) => x.country) ? "podium" : "columns";

/** `focus`: entries the poster's dek is about (lead-story.ts), so the art accents the same ones; defaults to the snapshot headline. */
type Props = { r: Ranking; w: number; h: number; t: Tone; s: Spec; note?: string; focus?: string[] };

const svg = (w: number, h: number, body: string) =>
  `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`).toString("base64")}`;
const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const nameOf = (x: RankedEntry) => x.name.replace(/ — .*$/, "");
const hex = (a: number) => Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
/** Entries the headline is about (or #1), which take the accent. */
const focusOf = (r: Ranking, override?: string[]) => {
  return new Set(storyFocus(r, override ?? rankingStory(r).focus));
};

function Canvas({ w, h, src, children }: { w: number; h: number; src: string; children?: React.ReactNode }) {
  return <div style={{ display: "flex", position: "relative", width: w, height: h }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
    <img src={src} width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
    {children}
  </div>;
}

/** A label positioned at (x, y) in the art box; `anchor` says which point of the label sits there. */
function Tag({ x, y, anchor = "l", children, style }: { x: number; y: number; anchor?: "l" | "r" | "c" | "t" | "b"; children: React.ReactNode; style?: React.CSSProperties }) {
  const tx = anchor === "r" ? "-100%" : anchor === "c" || anchor === "t" || anchor === "b" ? "-50%" : "0";
  const ty = anchor === "t" ? "0" : anchor === "b" ? "-100%" : "-50%";
  return <div style={{ display: "flex", position: "absolute", left: x, top: y, transform: `translate(${tx}, ${ty})`, whiteSpace: "nowrap", ...style }}>{children}</div>;
}

// ── mosaic ───────────────────────────────────────────────────────────────────────────────────────────────────────

function Mosaic({ r, w, h, t, s, focus: focusIn }: Props) {
  const e = ranked(r).filter((x) => x.value > 0);
  const total = e.reduce((a, x) => a + x.value, 0);
  const head = e.slice(0, 16);
  const rest = e.slice(16);
  const restSum = rest.reduce((a, x) => a + x.value, 0);
  type Item = RankedEntry & { others?: number };
  const items: { value: number; item: Item }[] = head.map((x) => ({ value: x.value, item: x }));
  if (restSum > 0) items.push({ value: restSum, item: { rank: 0, name: `${rest.length} others`, country: "", flag: "", value: restSum, others: rest.length } });
  const tiles = squarify(items, w, h);
  const focus = focusOf(r, focusIn);
  const gap = 3;
  const shade = (i: number) => (t.light ? "#2b1d0e" : "#ffffff") + hex(0.16 - Math.min(i, 12) * 0.008);
  // Tiles take their world region (where the total sits is the message); without countries, #1 takes the accent.
  const regions = [...new Set(head.map((x) => regionOf(x.country)).filter(Boolean))].sort();
  const byRegion = head.every((x) => x.country) && regions.length >= 2;
  const body = tiles.map(({ x, y, w: tw, h: th, item }, i) => {
    const fill = item.others ? "none" : byRegion ? regionColor(regionOf(item.country), t) + (i < 3 ? "" : "d9") : focus.has(item.name) ? s.accent : shade(i);
    const stroke = item.others ? ` stroke="${t.muted}" stroke-dasharray="6 5" stroke-width="1.5"` : "";
    return `<rect x="${(x + gap / 2).toFixed(1)}" y="${(y + gap / 2).toFixed(1)}" width="${Math.max(0, tw - gap).toFixed(1)}" height="${Math.max(0, th - gap).toFixed(1)}" rx="6" fill="${fill}"${stroke}/>`;
  }).join("");
  const pct = (v: number) => `${((v / total) * 100).toLocaleString("en-US", { maximumFractionDigits: v / total < 0.1 ? 1 : 0 })}%`;
  return <Canvas w={w} h={h} src={svg(w, h, body)}>
    {tiles.map(({ x, y, w: tw, h: th, item }) => {
      if (tw < 74 || th < 40) return null;
      const on = !item.others && focus.has(item.name);
      const ink = item.others ? t.ink : byRegion ? "#ffffff" : on ? (t.light ? "#fff" : "#111") : t.ink;
      const size = Math.max(13, Math.min(44, Math.sqrt(tw * th) / 6.5));
      const big = th > size * 3.2;
      const flagD = Math.round(Math.min(size * 1.3, tw * 0.3, th * 0.3));
      return <div key={item.name} style={{ display: "flex", flexDirection: "column", position: "absolute", left: x + 12, top: y + 10, width: tw - 24, height: th - 18, overflow: "hidden", color: ink }}>
        {item.flag && flagD >= 26 && <div style={{ display: "flex", marginBottom: 4 }}><Flag flag={item.flag} d={flagD} ring="#ffffffcc" /></div>}
        <span style={{ display: "flex", fontSize: Math.max(12, size * 0.42), fontWeight: 600, opacity: 0.9, whiteSpace: "nowrap" }}>{short(`${item.flag && flagD < 26 ? `${item.flag} ` : ""}${nameOf(item)}`, Math.max(6, Math.floor((tw - 24) / (size * 0.42 * 0.56))))}</span>
        <span style={{ display: "flex", fontFamily: "Anton", fontSize: size, lineHeight: 1.1 }}>{pct(item.value)}</span>
        {big && <span style={{ display: "flex", fontSize: Math.max(12, size * 0.38), fontWeight: 800, opacity: 0.85 }}>{formatValue(r, item.value)}</span>}
      </div>;
    })}
    <Tag x={w} y={h + 18} anchor="r" style={{ fontSize: 14, color: t.muted }}>{`Area = share of the ${e.length} listed`}</Tag>
    {byRegion && <Tag x={-16} y={h + 18} anchor="l" style={{}}><RegionLegend regions={regions} t={t} size={14} /></Tag>}
  </Canvas>;
}

// ── map ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function WorldMap({ r, w, h, t, s, note }: Props) {
  const e = ranked(r);
  const byCode = new Map(e.filter((x) => x.country).map((x) => [x.country, x]));
  const values = e.map((x) => x.value).sort((a, b) => a - b);
  const q = [0.2, 0.4, 0.6, 0.8].map((p) => values[Math.min(values.length - 1, Math.floor(p * values.length))]);
  const cls = (v: number) => q.filter((b) => v >= b).length;
  const alpha = [0.16, 0.34, 0.55, 0.78, 1];
  const scale = Math.min(w / MAP_W, (h - 30) / MAP_H);
  const ox = (w - MAP_W * scale) / 2, oy = 0;
  const body = `<g transform="translate(${ox.toFixed(1)} ${oy}) scale(${scale.toFixed(4)})">${mapShapes().map((m) => {
    const x = byCode.get(m.code);
    const fill = x ? s.accent + hex(alpha[cls(x.value)]) : (t.light ? "#2b1d0e14" : "#ffffff12");
    return `<path d="${m.d}" fill="${fill}" stroke="${t.bg}" stroke-width="${(0.8 / scale).toFixed(2)}"/>`;
  }).join("")}</g>`;
  // Leaders labelled at their centre points, placed so names do not collide.
  const leaders = e.slice(0, 6).flatMap((x) => {
    const c = x.country ? countryCoords(x.country) : undefined;
    const p = c ? projectPoint(c.lat, c.lng) : null;
    return p ? [{ x, px: ox + p[0] * scale, py: oy + p[1] * scale }] : [];
  });
  const text = (x: RankedEntry) => `${x.rank}  ${nameOf(x)}  ${formatValue(r, x.value)}`;
  const sides = placeLabels(leaders.map((l) => ({ x: l.px, y: l.py, r: 6, text: text(l.x) })), { w, h: h - 30 }, { charW: 9.5, lineH: 30, hideCrowded: true });
  const legend = [values[0], ...q, values[values.length - 1]];
  // A hand-drawn arrow from a note in the empty South Pacific to the leader (editorial annotation).
  const sea = projectPoint(-28, -168);
  const lead = leaders[0];
  // The note fills the ocean between the canvas edge and South America's west coast.
  const coast = projectPoint(-28, -82);
  const noteX = sea ? Math.max(0, ox + sea[0] * scale - 20) : 0;
  const noteW = coast ? Math.min(250, ox + coast[0] * scale - noteX - 12) : 0;
  const noteY = sea ? oy + sea[1] * scale - 40 : 0;
  // Skipped when a labelled leader sits in or beside that ocean (Andean countries, Australia's neighbours).
  const clear = leaders.every((l) => l.px > noteX + noteW + 170 || l.py < noteY - 50 || l.py > noteY + 150);
  const ann = note && sea && lead && noteW >= 150 && clear ? { x: noteX, y: noteY } : null;
  const arrow = ann && lead ? (() => {
    const x1 = ann.x + noteW * 0.6, y1 = ann.y - 8, x2 = lead.px - 8, y2 = lead.py + 10;
    const cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - 30;
    const ang = Math.atan2(y2 - cy, x2 - cx);
    const head = [ang + 2.6, ang - 2.6].map((a) => `${(x2 + Math.cos(a) * 12).toFixed(1)},${(y2 + Math.sin(a) * 12).toFixed(1)}`);
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${t.ink}" stroke-width="2" fill="none"/><polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${head.join(" ")}" fill="${t.ink}"/>`;
  })() : "";
  return <Canvas w={w} h={h} src={svg(w, h, body + arrow + leaders.map((l, i) => sides[i] ? `<circle cx="${l.px.toFixed(1)}" cy="${l.py.toFixed(1)}" r="6" fill="${t.ink}" stroke="${t.bg}" stroke-width="2.5"/>` : "").join(""))}>
    {leaders.map((l, i) => {
      const side = sides[i];
      if (!side) return null;
      const anchor = side === "r" ? "l" : side === "l" ? "r" : side === "t" ? "b" : "t";
      const dx = side === "r" ? 12 : side === "l" ? -12 : 0, dy = side === "t" ? -10 : side === "b" ? 10 : 0;
      return <Tag key={l.x.name} x={l.px + dx} y={l.py + dy} anchor={anchor} style={{ alignItems: "center", padding: "4px 10px", borderRadius: 8, background: t.light ? "#fffaf0e6" : "#000000b3", fontSize: 17, fontWeight: 600, color: t.ink }}>
        <span style={{ display: "flex", fontFamily: "Anton", color: s.accent, marginRight: 8 }}>{l.x.rank}</span>
        <span style={{ display: "flex", marginRight: 8 }}>{`${l.x.flag} ${short(nameOf(l.x), 16)}`}</span>
        <span style={{ display: "flex", fontWeight: 800 }}>{formatValue(r, l.x.value)}</span>
      </Tag>;
    })}
    {ann && <div style={{ display: "flex", position: "absolute", left: ann.x, top: ann.y, width: noteW, fontFamily: "Gloock", fontSize: Math.round(Math.min(20, noteW / 12)), lineHeight: 1.25, color: t.ink }}>{short(note!, 110)}</div>}
    <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, alignItems: "center", fontSize: 14, color: t.muted }}>
      {alpha.map((a, i) => <div key={i} style={{ display: "flex", alignItems: "center", marginRight: 14 }}>
        <div style={{ display: "flex", width: 22, height: 12, borderRadius: 3, background: s.accent + hex(a), marginRight: 6 }} />
        <span>{`${formatValue(r, legend[i])}–${formatValue(r, legend[i + 1])}`}</span>
      </div>)}
    </div>
  </Canvas>;
}

// ── swarm and diverging ──────────────────────────────────────────────────────────────────────────────────────────

/** Beeswarm: dots keep their exact x; each takes the free row nearest the axis. Null when some dot finds no free row. */
function swarm(xs: number[], rad: number, maxRows: number): number[] | null {
  const placed: { x: number; row: number }[] = [];
  const rows: number[] = [];
  for (const x of xs) {
    let found: number | undefined;
    for (let k = 0; k < maxRows * 2 + 1 && found === undefined; k++) {
      const row = k === 0 ? 0 : k % 2 ? (k + 1) / 2 : -k / 2;
      if (!placed.some((p) => p.row === row && Math.abs(p.x - x) < rad * 2.1)) found = row;
    }
    if (found === undefined) return null;
    placed.push({ x, row: found });
    rows.push(found);
  }
  return rows;
}

function Swarm({ r, w, h, t, s, diverging, focus: focusIn }: Props & { diverging?: boolean }) {
  const e = ranked(r);
  const vs = e.map((x) => x.value);
  const min = Math.min(...vs, diverging ? 0 : Infinity), max = Math.max(...vs, diverging ? 0 : -Infinity);
  const med = medianOf(vs);
  // A few huge values squash everyone else into one corner; a log scale keeps the field readable (and says so).
  const log = !diverging && min > 0 && max / med > 12;
  const f = (v: number) => (log ? Math.log10(v) : v);
  const lo = f(min), hi = f(max);
  const padX = 24;
  const X = (v: number) => padX + ((f(v) - lo) / (hi - lo || 1)) * (w - padX * 2);
  // Callouts sit in lanes above the dots, joined to their dot by a thin leader line.
  const laneH = 34, lanes = 3, laneTop = 6;
  const axisY = h - 40;
  const bandTop = laneTop + lanes * laneH + 18, bandH = axisY - 12 - bandTop;
  const cy = bandTop + bandH / 2;
  const order = e.map((x) => x).sort((a, b) => a.value - b.value);
  // Largest dot (up to 11px) at which every entry gets its own spot in the band; no dot ever covers another.
  let rad = 11, rows: number[] | null = null;
  for (; rad >= 2; rad -= 0.5) {
    rows = swarm(order.map((x) => X(x.value)), rad, Math.max(1, Math.floor(bandH / (rad * 2.1) / 2)));
    if (rows) break;
  }
  rows ??= order.map(() => 0);
  const pos = new Map(order.map((x, k) => [x, { px: X(x.value), py: cy + rows[k] * rad * 2.1 }]));
  const focus = focusOf(r, focusIn);
  const neg = t.light ? "#c0392b" : "#ff6b6b";
  const top = new Set(e.slice(0, 10).map((x) => x.name));
  const dots = e.map((x) => {
    const p = pos.get(x)!;
    const fill = diverging ? (x.value < 0 ? neg : s.accent) + (top.has(x.name) || x.value < 0 ? "" : "77")
      : focus.has(x.name) ? s.accent : top.has(x.name) ? s.accent + "aa" : (t.light ? "#2b1d0e" : "#ffffff") + "3a";
    return `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${rad.toFixed(1)}" fill="${fill}"/>`;
  }).join("");
  // Callouts in priority order (#1 first, so it always gets a lane): the leaders, and the lowest entries when diverging.
  const wanted = diverging ? [...e.slice(0, 4), ...e.slice(-3).reverse()] : e.slice(0, 6);
  const text = (x: RankedEntry) => `${x.flag} ${short(nameOf(x), 16)} ${formatValue(r, x.value)}`;
  const boxes: { lane: number; x0: number; x1: number }[] = [];
  const callouts = wanted.flatMap((x) => {
    const p = pos.get(x)!;
    const bw = text(x).length * 9.4 + 18;
    const x0 = Math.max(0, Math.min(w - bw, p.px - bw / 2));
    for (let lane = 0; lane < lanes; lane++) {
      if (boxes.some((b) => b.lane === lane && x0 < b.x1 + 8 && b.x0 < x0 + bw + 8)) continue;
      boxes.push({ lane, x0, x1: x0 + bw });
      return [{ x, p, lane, x0 }];
    }
    return [];
  });
  const laneY = (lane: number) => laneTop + lane * laneH + laneH / 2;
  const leaders = callouts.map((c) => `<line x1="${c.p.px.toFixed(1)}" y1="${(laneY(c.lane) + 13).toFixed(1)}" x2="${c.p.px.toFixed(1)}" y2="${(c.p.py - rad - 2).toFixed(1)}" stroke="${t.muted}" stroke-width="1.2"/>`).join("");
  const zero = diverging ? `<line x1="${X(0).toFixed(1)}" x2="${X(0).toFixed(1)}" y1="${bandTop - 6}" y2="${axisY}" stroke="${t.ink}" stroke-width="2"/>` : "";
  const medLine = `<line x1="${X(med).toFixed(1)}" x2="${X(med).toFixed(1)}" y1="${bandTop - 6}" y2="${axisY}" stroke="${t.muted}" stroke-width="1.5" stroke-dasharray="5 5"/>`;
  const axis = `<line x1="${padX}" x2="${w - padX}" y1="${axisY}" y2="${axisY}" stroke="${t.muted}" stroke-width="1.5"/>`;
  const ticks = diverging ? [min, 0, max] : [min, max];
  return <Canvas w={w} h={h} src={svg(w, h, axis + medLine + zero + leaders + dots)}>
    {callouts.map((c) => {
      const isNeg = diverging && c.x.value < 0;
      const on = c.x.rank === 1 || (diverging && c.x === e[e.length - 1]);
      return <Tag key={c.x.name} x={c.x0} y={laneY(c.lane)} anchor="l" style={{ alignItems: "center", fontSize: 17, fontWeight: 600, color: t.ink, padding: "3px 9px", borderRadius: 6, background: on ? (isNeg ? neg : s.accent) + "33" : t.light ? "#fffaf0d9" : "#0000008c", border: `1px solid ${isNeg ? neg : s.accent}${on ? "" : "55"}` }}>
        <span style={{ display: "flex", marginRight: 7 }}>{`${c.x.flag} ${short(nameOf(c.x), 16)}`}</span>
        <span style={{ display: "flex", fontWeight: 800, color: isNeg ? neg : s.accent }}>{formatValue(r, c.x.value)}</span>
      </Tag>;
    })}
    {(() => {
      // The median label sits on the axis row unless it would run into the min/max tick labels (a skewed field puts
      // the median right next to one end); then it drops to the row below, on the left where the footnote is not.
      const label = `Median ${formatValue(r, med)}`;
      const half = label.length * 4.2 + 6;
      const mx = Math.min(w - 90, Math.max(90, X(med)));
      const tickW = (v: number) => formatValue(r, v).length * 8.6 + 10;
      const clash = mx - half < X(min) + tickW(min) || mx + half > X(max) - tickW(max);
      return <Tag x={clash ? Math.max(half, Math.min(mx, w * 0.55)) : mx} y={clash ? h - 4 : axisY + 18} anchor="c" style={{ fontSize: 14, color: t.muted }}>{label}</Tag>;
    })()}
    {ticks.map((v, i) => i === 1 && diverging ? null : <Tag key={i} x={X(v)} y={axisY + 18} anchor={i === 0 ? "l" : "r"} style={{ fontSize: 15, fontWeight: 600, color: t.muted }}>{formatValue(r, v)}</Tag>)}
    <Tag x={w} y={h - 4} anchor="r" style={{ fontSize: 13, color: t.muted }}>{`Each dot is one of ${e.length}${log ? " · log scale" : ""}`}</Tag>
  </Canvas>;
}

// ── bubbles ──────────────────────────────────────────────────────────────────────────────────────────────────────

function Bubbles({ r, w, h, t, s, focus: focusIn }: Props) {
  const e = ranked(r).filter((x) => x.value > 0).slice(0, 24);
  const maxV = e[0].value;
  const sumRel = e.reduce((a, x) => a + x.value / maxV, 0);
  const R = Math.sqrt((0.5 * w * h) / (Math.PI * sumRel));
  const placed: { x: number; y: number; rr: number; e: RankedEntry }[] = [];
  const cx = w / 2, cy = h / 2;
  for (const x of e) {
    const rr = Math.sqrt(x.value / maxV) * R; // area ∝ value
    let spot: { x: number; y: number } | undefined;
    for (let k = 0; k < 4000 && !spot; k++) {
      const a = k * 0.35, d = k * 0.9;
      const px = cx + Math.cos(a) * d * (w / h), py = cy + Math.sin(a) * d;
      if (px - rr < 0 || px + rr > w || py - rr < 0 || py + rr > h) continue;
      if (placed.every((p) => Math.hypot(p.x - px, p.y - py) >= p.rr + rr + 4)) spot = { x: px, y: py };
    }
    if (spot) placed.push({ ...spot, rr, e: x });
  }
  const focus = focusOf(r, focusIn);
  const regions = [...new Set(placed.map((p) => regionOf(p.e.country)).filter(Boolean))].sort();
  const byRegion = placed.every((p) => p.e.country) && regions.length >= 2;
  const body = placed.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.rr.toFixed(1)}" fill="${byRegion ? regionColor(regionOf(p.e.country), t) + (i < 3 ? "" : "cc") : focus.has(p.e.name) ? s.accent : i < 3 ? s.accent + "aa" : (t.light ? "#2b1d0e" : "#ffffff") + hex(0.14 + 0.1 * (1 - i / placed.length))}"${i === 0 ? ` stroke="${t.ink}" stroke-width="3"` : ""}/>`).join("");
  return <Canvas w={w} h={h} src={svg(w, h, body)}>
    {placed.map((p) => {
      if (p.rr < 30) return null;
      const on = focus.has(p.e.name);
      const size = Math.min(40, p.rr / 2.6);
      return <Tag key={p.e.name} x={p.x} y={p.y} anchor="c" style={{ flexDirection: "column", alignItems: "center", color: byRegion ? "#ffffff" : on ? (t.light ? "#fff" : "#111") : t.ink }}>
        {p.rr >= 44 && <Flag flag={p.e.flag} d={Math.round(p.rr * 0.42)} ring="#ffffffcc" />}
        <span style={{ display: "flex", fontSize: Math.max(12, size * 0.5), fontWeight: 600 }}>{`${p.rr >= 44 ? "" : `${p.e.flag} `}${short(nameOf(p.e), Math.max(6, Math.floor((p.rr * 1.7) / (size * 0.5 * 0.56))))}`}</span>
        <span style={{ display: "flex", fontFamily: "Anton", fontSize: size }}>{formatValue(r, p.e.value)}</span>
      </Tag>;
    })}
    <Tag x={w} y={h + 18} anchor="r" style={{ fontSize: 14, color: t.muted }}>{`Circle area = value · top ${placed.length} of ${r.items.length}`}</Tag>
    {byRegion && <Tag x={-16} y={h + 18} anchor="l" style={{}}><RegionLegend regions={regions} t={t} size={14} /></Tag>}
  </Canvas>;
}

// ── typographic rank list ────────────────────────────────────────────────────────────────────────────────────────

function TypeList({ r, w, h, t, s }: Props) {
  const e = ranked(r).slice(0, 10);
  const cols = 2, per = Math.ceil(e.length / cols);
  const cellH = Math.floor(h / per), colW = Math.floor(w / cols);
  const num = Math.min(cellH * 0.9, 88);
  return <div style={{ display: "flex", width: w, height: h }}>
    {[0, 1].map((c) => <div key={c} style={{ display: "flex", flexDirection: "column", width: colW }}>
      {e.slice(c * per, c * per + per).map((x) => {
        const lead = x.rank <= 3;
        return <div key={x.name} style={{ display: "flex", alignItems: "center", height: cellH, borderTop: `1px solid ${t.track}` }}>
          <span style={{ display: "flex", width: num * 1.15, fontFamily: "Anton", fontSize: num, lineHeight: 1, color: lead ? s.accent : t.track.slice(0, 7) + "55" }}>{x.rank}</span>
          <div style={{ display: "flex", flexDirection: "column", width: colW - num * 1.15 - 20 }}>
            <span style={{ display: "flex", fontSize: Math.min(30, cellH * 0.34), fontWeight: lead ? 800 : 600, color: lead ? t.ink : t.muted, whiteSpace: "nowrap", overflow: "hidden" }}>{short(nameOf(x), 30)}</span>
            {x.flag && <div style={{ display: "flex", marginTop: 4 }}><Flag flag={x.flag} d={Math.round(Math.min(30, cellH * 0.3))} ring={t.light ? "#2b1d0e" : "#0b0b0b"} /></div>}
          </div>
        </div>;
      })}
    </div>)}
  </div>;
}

// ── hero number ──────────────────────────────────────────────────────────────────────────────────────────────────

function Hero({ r, w, h, t, s }: Props) {
  const [a, ...rest] = ranked(r);
  const others = rest.slice(0, 5);
  const big = Math.min(h * 0.42, (w * 0.5) / Math.max(4, formatValue(r, a.value).length * 0.5));
  const max = a.value;
  return <div style={{ display: "flex", width: w, height: h, alignItems: "center" }}>
    <div style={{ display: "flex", flexDirection: "column", width: w * 0.52 }}>
      <span style={{ display: "flex", fontSize: 26, fontWeight: 600, color: t.muted }}>{`#1  ${a.flag} ${nameOf(a)}`}</span>
      <span style={{ display: "flex", fontFamily: "Anton", fontSize: big, lineHeight: 1.05, color: s.accent }}>{formatValue(r, a.value)}</span>
      {rest[0] && rest[0].value > 0 && <span style={{ display: "flex", fontSize: 22, color: t.ink }}>{`${(a.value / rest[0].value).toLocaleString("en-US", { maximumFractionDigits: 1 })}× #2 ${nameOf(rest[0])}`}</span>}
    </div>
    <div style={{ display: "flex", flexDirection: "column", width: w * 0.48 }}>
      {[a, ...others].map((x) => <div key={x.name} style={{ display: "flex", alignItems: "center", height: Math.min(56, h / 6.5) }}>
        <span style={{ display: "flex", width: 190, fontSize: 19, fontWeight: 600, color: x === a ? t.ink : t.muted, whiteSpace: "nowrap", overflow: "hidden" }}>{`${x.flag} ${short(nameOf(x), 15)}`}</span>
        <div style={{ display: "flex", width: Math.max(6, (x.value / max) * (w * 0.48 - 320)), height: 18, borderRadius: 4, background: x === a ? s.accent : t.track }} />
        <span style={{ display: "flex", marginLeft: 10, fontSize: 19, fontWeight: 800 }}>{formatValue(r, x.value)}</span>
      </div>)}
    </div>
  </div>;
}

// ── columns ──────────────────────────────────────────────────────────────────────────────────────────────────────

function Columns({ r, w, h, t, s, focus: focusIn }: Props) {
  const e = ranked(r).slice(0, 10);
  const max = Math.max(...e.map((x) => x.value));
  const colW = w / e.length;
  const top = 40, bottom = 64;
  const H = h - top - bottom;
  const focus = focusOf(r, focusIn);
  const grey = (t.light ? "#2b1d0e" : "#ffffff") + "33";
  const body = e.map((x, i) => {
    const ch = Math.max(4, (x.value / max) * H);
    const bw = colW * 0.62;
    return `<rect x="${(i * colW + (colW - bw) / 2).toFixed(1)}" y="${(top + H - ch).toFixed(1)}" width="${bw.toFixed(1)}" height="${ch.toFixed(1)}" rx="4" fill="${focus.has(x.name) ? s.accent : grey}"/>`;
  }).join("") + `<line x1="0" x2="${w}" y1="${top + H}" y2="${top + H}" stroke="${t.muted}" stroke-width="1.5"/>`;
  return <Canvas w={w} h={h} src={svg(w, h, body)}>
    {e.map((x, i) => {
      const ch = Math.max(4, (x.value / max) * H);
      const on = focus.has(x.name);
      return <div key={x.name} style={{ display: "flex" }}>
        <Tag x={i * colW + colW / 2} y={top + H - ch - 8} anchor="b" style={{ fontFamily: on ? "Anton" : "Inter", fontSize: on ? 26 : 18, fontWeight: 800, color: on ? s.accent : t.ink }}>{short(formatValue(r, x.value), 11)}</Tag>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", left: i * colW + 2, top: top + H + 8, width: colW - 4, fontSize: 15, fontWeight: 600, color: on ? t.ink : t.muted, textAlign: "center" }}>
          <span style={{ display: "flex" }}>{x.flag || `#${x.rank}`}</span>
          <span style={{ display: "flex", textAlign: "center", justifyContent: "center", lineHeight: 1.15 }}>{short(nameOf(x), 26)}</span>
        </div>
      </div>;
    })}
  </Canvas>;
}

// ── list (fallback) ──────────────────────────────────────────────────────────────────────────────────────────────

function List({ r, w, h, t, s }: Props) {
  if (ranked(r).slice(0, 10).every((x) => x.value > 0) && !isOrdinal(r)) return <PillList r={r} w={w} h={h} t={t} s={s} />;
  const list = barList(r, 10, false);
  const l = listLayout(list, w, h, { maxRow: 56, maxFont: 26, minFont: 17, nameRoom: 440, valueW: 200, fontFactor: 0.52 });
  return <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: w, height: h }}><BarListView list={list} t={t} s={s} l={l} /></div>;
}

export function PosterArt({ kind, ...p }: Props & { kind: ArtKind }) {
  switch (kind) {
    case "mosaic": return <Mosaic {...p} />;
    case "map": return <WorldMap {...p} />;
    case "swarm": return <Swarm {...p} />;
    case "diverging": return <Swarm {...p} diverging />;
    case "bubbles": return <Bubbles {...p} />;
    case "type": return <TypeList {...p} />;
    case "hero": return <Hero {...p} />;
    case "columns": return <Columns {...p} />;
    case "rings": return <RingsArt {...p} />;
    case "podium": return <PodiumArt {...p} />;
    case "skyline": return <SkylineArt {...p} />;
    default: return <List {...p} />;
  }
}

/** Display face for the title, varied by the kind of picture so a grid of posters does not share one voice. */
export const TITLE_FONT: Record<ArtKind, { family: string; charW: number }> = {
  mosaic: { family: "Gloock", charW: 0.74 },
  map: { family: "Gloock", charW: 0.74 },
  swarm: { family: "Big Shoulders", charW: 0.56 },
  diverging: { family: "Big Shoulders", charW: 0.56 },
  bubbles: { family: "Anton", charW: 0.5 },
  type: { family: "Gloock", charW: 0.74 },
  hero: { family: "Anton", charW: 0.5 },
  columns: { family: "Big Shoulders", charW: 0.56 },
  rings: { family: "Gloock", charW: 0.74 },
  podium: { family: "Big Shoulders", charW: 0.56 },
  skyline: { family: "Big Shoulders", charW: 0.56 },
  list: { family: "Anton", charW: 0.5 },
};
