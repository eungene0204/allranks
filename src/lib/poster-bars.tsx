import "server-only";
import { formatValue, ranked } from "./format";
import type { Spec, Tone } from "./poster-spec";
import { ORDINAL_UNIT, storyBars, type StoryBar } from "./story";
import type { Ranking } from "./types";

// The ranked bar list both posters are built on (poster.tsx 5:3, poster-tall.tsx 4:5): rank badge, flag and name,
// a bar on one scale, the value at the bar's end. Values come from storyBars(), so a poster matches the page table;
// the entries the headline names take the accent and the rest stay grey.

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
export const displayName = (x: StoryBar) => x.name.replace(/ — .*$/, "");

const median = (vs: number[]) => {
  const v = [...vs].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

export type BarList = { bars: StoryBar[]; mid?: StoryBar; valueShown: boolean };

/** Top `n` rows, plus (with `withMedian`) a median row for the whole list on the same scale. */
export function barList(r: Ranking, n: number, withMedian: boolean): BarList {
  // Ordinal lists (editorial orders, "Rank" values) show the rank badge only; the number would repeat it.
  const valueShown = r.unit !== "Rank" && !ORDINAL_UNIT.test(r.unit);
  // storyBars drops lengths when any row in the ranking is negative; the top rows can still be drawn from zero when
  // every one of them is positive (fastest growth: the top 10 are all above zero even though the tail is not).
  const negatives = valueShown && r.items.some((e) => e.value < 0);
  const top = ranked(r).slice(0, n);
  const max = Math.max(...top.map((e) => e.value));
  const bars = storyBars(r, n).map((b, i) =>
    b.pct === null && negatives && max > 0 && top.every((e) => e.value > 0) ? { ...b, pct: (top[i].value / max) * 100 } : b);
  // Only for lists longer than the rows shown and for real quantities (an ordinal "median rank" says nothing).
  const all = r.items.map((e) => e.value);
  const m = withMedian && valueShown && r.unit !== "yes/no (1=yes)" && all.length > n ? median(all) : undefined;
  const mid: StoryBar | undefined = m === undefined ? undefined : {
    rank: 0, name: `Median of ${all.length}`, flag: "", formatted: formatValue(r, m), hl: false,
    pct: bars[0]?.pct != null && m > 0 && max > 0 ? (m / max) * 100 : null,
  };
  return { bars, mid, valueShown };
}

export type ListLayout = { rowH: number; font: number; nameW: number; nameMax: number; barMax: number };

/** Row height, font and column widths for a list `width` wide and `height` tall. Long names (universities,
 *  companies) get a smaller font, down to `minFont`, before any name is cut. */
export function listLayout(list: BarList, width: number, height: number, opts: { maxRow: number; maxFont: number; minFont: number; nameRoom: number; valueW: number; fontFactor?: number }): ListLayout {
  const rows = [...list.bars, ...(list.mid ? [list.mid] : [])];
  const rowH = Math.min(opts.maxRow, Math.floor(height / Math.max(rows.length, 1)));
  const nameRoom = list.valueShown ? opts.nameRoom : Math.round(opts.nameRoom * 1.5);
  const longest = Math.max(...rows.map((b) => displayName(b).length));
  const font = Math.max(opts.minFont, Math.min(opts.maxFont, Math.round(rowH * (opts.fontFactor ?? 0.42)), Math.floor(nameRoom / (longest * 0.56 + 1.6))));
  // Inter semibold ≤ 0.6em a character, flag ≈ 1.6em.
  const nameW = Math.min(nameRoom, Math.max(font * 7, longest * font * 0.6 + font * 1.6));
  const nameMax = Math.floor((nameW - font * 1.6) / (font * 0.56));
  const valueW = list.valueShown ? opts.valueW : 20;
  const barMax = width - Math.round(rowH * 0.6) - 16 - nameW - 14 - valueW;
  return { rowH, font, nameW, nameMax, barMax };
}

export function BarRow({ x, t, s, l, valueShown }: { x: StoryBar; t: Tone; s: Spec; l: ListLayout; valueShown: boolean }) {
  const lead = x.rank === 1;
  const grey = t.light ? "#2b1d0e38" : "#ffffff3d";
  const badge = Math.round(l.rowH * 0.6);
  return <div style={{ display: "flex", alignItems: "center", height: l.rowH }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: badge, height: badge, borderRadius: badge, marginRight: 16, background: x.rank === 0 ? "transparent" : x.hl ? s.accent : t.track, border: x.rank === 0 ? `2px dashed ${t.muted}` : "none", color: x.hl ? (t.light ? "#fff" : "#111") : t.muted, fontFamily: "Anton", fontSize: Math.round(badge * 0.55) }}>{x.rank === 0 ? "" : x.rank}</div>
    <span style={{ display: "flex", width: l.nameW, marginRight: 14, fontSize: l.font, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", color: x.hl ? t.ink : t.muted }}>{`${x.flag ? `${x.flag} ` : ""}${short(displayName(x), l.nameMax)}`}</span>
    {x.pct !== null && <div style={{ display: "flex", width: Math.max(12, (x.pct / 100) * l.barMax), height: Math.round(l.rowH * 0.56), borderRadius: 6, backgroundImage: x.hl ? `linear-gradient(90deg, ${s.accent}99, ${s.accent})` : `linear-gradient(90deg, ${grey}, ${grey})` }} />}
    {valueShown && <span style={{ display: "flex", marginLeft: 14, fontFamily: lead ? "Anton" : "Inter", fontSize: lead ? Math.round(l.font * 1.35) : l.font, fontWeight: 800, color: x.hl ? s.accent : t.ink }}>{short(x.formatted, 14)}</span>}
  </div>;
}

/** The list itself: the top rows, then the median row under a dashed rule. */
export function BarListView({ list, t, s, l }: { list: BarList; t: Tone; s: Spec; l: ListLayout }) {
  return <div style={{ display: "flex", flexDirection: "column" }}>
    {list.bars.map((x) => <BarRow key={`${x.rank}-${x.name}`} x={x} t={t} s={s} l={l} valueShown={list.valueShown} />)}
    {list.mid && <div style={{ display: "flex", borderTop: `2px dashed ${t.track}`, marginTop: 4 }}>
      <BarRow x={list.mid} t={t} s={s} l={l} valueShown={list.valueShown} />
    </div>}
  </div>;
}
