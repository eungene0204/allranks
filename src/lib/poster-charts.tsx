import "server-only";
import { ranked } from "./format";
import type { ChartKind, Tone } from "./poster-spec";
import { storyBars } from "./story";
import type { Ranking } from "./types";

// The data block of a poster in one of seven shapes, so a grid of cards does not read as seven bar charts in a row.
// Every value and label comes from storyBars() (the share card's rows); only the drawing differs.

export type Row = { rank: number; name: string; flag: string; formatted: string; value: number; share: number | null };

/** Top rows with a 0–1 length relative to the leader (null when the list has negative values or no magnitude). */
export function posterRows(r: Ranking, n: number): Row[] {
  const bars = storyBars(r, n);
  const values = ranked(r).slice(0, n).map((e) => e.value);
  // Rank lists keep storyBars' rank-based length; real quantities are scaled to the largest shown value when all are positive.
  const positive = values.every((v) => v > 0);
  const top = Math.max(...values);
  return bars.map((b, i) => ({
    rank: b.rank, name: b.name.replace(/ — .*$/, ""), flag: b.flag, formatted: b.formatted, value: values[i],
    share: r.unit === "Rank" ? (b.pct === null ? null : b.pct / 100) : positive ? values[i] / top : null,
  }));
}

/** Full scale for ring charts: "(0–10)" style units, percentages out of 100, otherwise the leader. */
function ringMax(r: Ranking, rows: Row[]) {
  const range = r.unit.match(/\(0\s*[–-]\s*(\d+)\)/);
  if (range) return Number(range[1]);
  if (/%/.test(r.unit)) return 100;
  return Math.max(...rows.map((x) => x.value));
}

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const label = (x: Row, max: number) => `${x.flag ? `${x.flag} ` : ""}${short(x.name, max)}`;

type Props = { r: Ranking; rows: Row[]; t: Tone; accent: string; height: number };
const WIDTH = 540;

function Bars({ rows, t, accent }: Props) {
  return <div style={{ display: "flex", flexDirection: "column", width: WIDTH }}>
    {rows.map((x) => (
      <div key={`${x.rank}-${x.name}`} style={{ display: "flex", alignItems: "center", height: 44 }}>
        <span style={{ display: "flex", width: 38, fontFamily: "Anton", fontSize: 28, color: x.rank <= 3 ? accent : t.muted }}>{x.rank}</span>
        <span style={{ display: "flex", width: 196, fontSize: 20, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden" }}>{label(x, 16)}</span>
        {x.share !== null && <div style={{ display: "flex", width: 160, height: 20, borderRadius: 10, background: t.track }}>
          <div style={{ display: "flex", width: Math.max(10, x.share * 160), height: 20, borderRadius: 10, backgroundImage: `linear-gradient(90deg, ${accent}80, ${accent})` }} />
        </div>}
        <span style={{ display: "flex", marginLeft: 12, fontSize: 19, fontWeight: 800 }}>{short(x.formatted, 14)}</span>
      </div>
    ))}
  </div>;
}

/** Thin stem with a dot at the value; the leader's dot is larger. */
function Lollipop({ rows, t, accent }: Props) {
  return <div style={{ display: "flex", flexDirection: "column", width: WIDTH }}>
    {rows.map((x, i) => {
      const len = Math.max(14, (x.share ?? 1) * 190);
      const dot = i === 0 ? 22 : 16;
      return <div key={`${x.rank}-${x.name}`} style={{ display: "flex", alignItems: "center", height: 44 }}>
        <span style={{ display: "flex", width: 210, fontSize: 20, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden" }}>{label(x, 17)}</span>
        <div style={{ display: "flex", alignItems: "center", width: 200 }}>
          <div style={{ display: "flex", width: len, height: 3, background: `${accent}99` }} />
          <div style={{ display: "flex", width: dot, height: dot, borderRadius: dot, background: accent, border: `3px solid ${t.bg}`, marginLeft: -dot / 2, boxShadow: `0 0 12px ${accent}` }} />
        </div>
        <span style={{ display: "flex", marginLeft: 8, fontSize: 19, fontWeight: 800, color: i === 0 ? accent : t.ink }}>{short(x.formatted, 14)}</span>
      </div>;
    })}
  </div>;
}

/** Vertical columns with the value on top and the name underneath. */
function Columns({ rows, t, accent, height }: Props) {
  const maxH = Math.max(80, height - 74);
  const w = Math.floor(WIDTH / rows.length);
  return <div style={{ display: "flex", alignItems: "flex-end", width: WIDTH, height }}>
    {rows.map((x, i) => (
      <div key={`${x.rank}-${x.name}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
        <span style={{ display: "flex", fontSize: 19, fontWeight: 800, marginBottom: 6, color: i === 0 ? accent : t.ink }}>{short(x.formatted, 10)}</span>
        <div style={{ display: "flex", width: w - 30, height: Math.max(12, (x.share ?? 1) * maxH), borderRadius: "10px 10px 2px 2px", backgroundImage: `linear-gradient(180deg, ${accent}, ${accent}55)` }} />
        <span style={{ display: "flex", marginTop: 8, fontSize: 15, fontWeight: 600, color: t.muted, whiteSpace: "nowrap" }}>{label(x, 10)}</span>
      </div>
    ))}
  </div>;
}

/** Circles with area proportional to the value, standing on one baseline. */
function Bubbles({ rows, t, accent, height }: Props) {
  const maxD = Math.min(150, height - 40);
  const w = Math.floor(WIDTH / rows.length);
  return <div style={{ display: "flex", alignItems: "flex-end", width: WIDTH, height }}>
    {rows.map((x, i) => {
      const d = Math.min(w - 8, Math.max(46, Math.sqrt(x.share ?? 1) * maxD));
      return <div key={`${x.rank}-${x.name}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: d, height: d, borderRadius: d, backgroundImage: `radial-gradient(circle at 35% 30%, ${accent}, ${accent}88)`, opacity: i === 0 ? 1 : 0.85 }}>
          <span style={{ display: "flex", fontSize: d > 80 ? 20 : 14, fontWeight: 800, color: t.light ? "#fff" : "#111" }}>{short(x.formatted, 8)}</span>
        </div>
        <span style={{ display: "flex", marginTop: 8, fontSize: 15, fontWeight: 600, color: t.muted, whiteSpace: "nowrap" }}>{label(x, 10)}</span>
      </div>;
    })}
  </div>;
}

const ringSvg = (share: number, accent: string, track: string) => {
  const c = 2 * Math.PI * 40;
  return `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="${track}" stroke-width="11"/><circle cx="50" cy="50" r="40" fill="none" stroke="${accent}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${(share * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/></svg>`).toString("base64")}`;
};

/** One progress ring per entry against the measure's full scale (100%, 10 points…). */
function Rings({ r, rows, t, accent, height }: Props) {
  const max = ringMax(r, rows);
  const d = Math.min(98, height - 46);
  const w = Math.floor(WIDTH / rows.length);
  return <div style={{ display: "flex", alignItems: "flex-end", width: WIDTH, height }}>
    {rows.map((x) => (
      <div key={`${x.rank}-${x.name}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
        <div style={{ display: "flex", position: "relative", width: d, height: d, alignItems: "center", justifyContent: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
          <img src={ringSvg(Math.min(1, Math.max(0.02, x.value / max)), accent, t.light ? "#2b1d0e1f" : "#ffffff22")} width={d} height={d} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
          <span style={{ display: "flex", fontSize: x.formatted.length > 5 ? 15 : 18, fontWeight: 800 }}>{short(x.formatted, 7)}</span>
        </div>
        <span style={{ display: "flex", marginTop: 8, fontSize: 15, fontWeight: 600, color: t.muted, whiteSpace: "nowrap" }}>{label(x, 10)}</span>
      </div>
    ))}
  </div>;
}

/** The leader's value as a headline number, the runners-up in one line beneath. */
function Leader({ rows, t, accent }: Props) {
  const [first, ...rest] = rows;
  return <div style={{ display: "flex", flexDirection: "column", width: WIDTH }}>
    <div style={{ display: "flex", alignItems: "center", fontSize: 22, fontWeight: 600, color: t.muted }}>
      <span style={{ display: "flex", fontFamily: "Anton", fontSize: 26, color: accent, marginRight: 10 }}>#1</span>{label(first, 26)}
    </div>
    <span style={{ display: "flex", fontFamily: "Anton", fontSize: 92, lineHeight: 1.05, color: accent }}>{short(first.formatted, 12)}</span>
    <div style={{ display: "flex", marginTop: 10, paddingTop: 10, borderTop: `1px solid ${t.track}` }}>
      {rest.slice(0, 3).map((x) => (
        <div key={`${x.rank}-${x.name}`} style={{ display: "flex", flexDirection: "column", width: 176 }}>
          <span style={{ display: "flex", fontSize: 15, color: t.muted, whiteSpace: "nowrap" }}>#{x.rank} {label(x, 13)}</span>
          <span style={{ display: "flex", fontSize: 22, fontWeight: 800 }}>{short(x.formatted, 12)}</span>
        </div>
      ))}
    </div>
  </div>;
}

/** Second, first and third on podium steps, for lists whose value is the rank itself. */
function Podium({ rows, t, accent, height }: Props) {
  const steps = [rows[1], rows[0], rows[2]].filter(Boolean);
  const hs = [0.62, 1, 0.42];
  const maxH = Math.max(70, height - 86);
  return <div style={{ display: "flex", alignItems: "flex-end", width: WIDTH, height }}>
    {steps.map((x, i) => (
      <div key={`${x.rank}-${x.name}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 170, marginRight: 8 }}>
        <span style={{ display: "flex", fontSize: 17, fontWeight: 700, marginBottom: 8, whiteSpace: "nowrap" }}>{label(x, 15)}</span>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "center", width: 170, height: hs[i] * maxH, borderRadius: "10px 10px 0 0", backgroundImage: `linear-gradient(180deg, ${i === 1 ? accent : `${accent}99`}, ${accent}33)`, paddingTop: 6 }}>
          <span style={{ display: "flex", fontFamily: "Anton", fontSize: i === 1 ? 52 : 38, color: t.light ? "#fff" : t.bg }}>{x.rank}</span>
        </div>
      </div>
    ))}
  </div>;
}

const CHARTS: Record<ChartKind, (p: Props) => React.ReactElement> = { bars: Bars, lollipop: Lollipop, columns: Columns, bubbles: Bubbles, rings: Rings, leader: Leader, podium: Podium };

/** How many entries each shape shows, given the room left under the title. */
export const chartRows = (kind: ChartKind, height: number) =>
  kind === "podium" ? 3 : kind === "leader" ? 4 : kind === "bars" || kind === "lollipop" ? Math.max(3, Math.min(5, Math.floor(height / 44))) : 5;

export function PosterChart({ kind, ...p }: Props & { kind: ChartKind }) {
  // Lengths and areas need positive magnitudes; lists with negative values fall back to the headline-number layout.
  const Chart = CHARTS[kind !== "leader" && kind !== "podium" && kind !== "bars" && p.rows.some((x) => x.share === null) ? "leader" : kind];
  return <Chart {...p} />;
}
