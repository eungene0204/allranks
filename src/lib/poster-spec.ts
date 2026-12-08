import "server-only";
import { createHash } from "node:crypto";
import { allRankings } from "./data";
import { isPopularRanking, latestHomeRankings } from "./home-rankings";
import type { Ranking } from "./types";

// Poster titles, colours and Fluent Emoji objects (see poster.tsx). Kept apart from the renderer so ranking cards
// can ask for a poster's URL without loading next/og.

/** Bump when the poster layout changes; part of the image URL so browsers and the CDN never show an old design. */
const POSTER_STYLE = 4;

export type Tone = { bg: string; ink: string; muted: string; track: string; dots: string; light?: boolean };
export const DARK: Tone = { bg: "#161616", ink: "#ffffff", muted: "#a3a3a3", track: "#ffffff14", dots: "#ffffff0b" };
const NAVY: Tone = { bg: "#0d1626", ink: "#ffffff", muted: "#9fb0c8", track: "#ffffff14", dots: "#ffffff0b" };
export const CREAM: Tone = { bg: "#f5e7cc", ink: "#2b1d0e", muted: "#6b5a44", track: "#2b1d0e12", dots: "#2b1d0e0d", light: true };
const GREEN: Tone = { bg: "#0f2a1d", ink: "#ffffff", muted: "#a7c4b2", track: "#ffffff14", dots: "#ffffff0b" };
const PLUM: Tone = { bg: "#1c1230", ink: "#ffffff", muted: "#b5a8cc", track: "#ffffff14", dots: "#ffffff0b" };

/** Three Fluent Emoji 3D objects (file names in assets/poster-art/): the large hero, then two smaller accents. */
type Art = [string, string, string];
/** Shape of the data block (see poster-charts.tsx): bars, lollipop, columns, bubbles, rings, leader or podium. */
export type ChartKind = "bars" | "lollipop" | "columns" | "bubbles" | "rings" | "leader" | "podium";
export type Spec = { over?: string; a: string; b: string; under?: string; chart: ChartKind; art: Art; accent: string; tone?: Tone };

/** Hand-written titles for the popular rankings; each claim matches the ranking's order and unit. */
const SPECS: Record<string, Spec> = {
  "big-mac": { over: "What a burger costs worldwide", a: "BIG MAC", b: "PRICES", under: "Price of a Big Mac in US dollars", chart: "columns", art: ["hamburger", "french-fries", "cup-with-straw"], accent: "#d8451f", tone: CREAM },
  billionaires: { over: "Where the world's", a: "BILLIONAIRES", b: "LIVE", chart: "bubbles", art: ["money-bag", "gem-stone", "crown"], accent: "#f4c430" },
  "corruption-perceptions": { over: "The world's", a: "CLEANEST", b: "GOVERNMENTS", under: "Least perceived public-sector corruption", chart: "rings", art: ["balance-scale", "magnifying-glass-tilted-left", "envelope"], accent: "#5fd38d", tone: GREEN },
  "gdp-growth": { over: "The world's", a: "FASTEST", b: "GROWING", under: "Economies by real GDP growth", chart: "lollipop", art: ["rocket", "sparkles", "chequered-flag"], accent: "#4fe0ae", tone: NAVY },
  "gdp-nominal": { over: "The world's", a: "BIGGEST", b: "ECONOMIES", under: "Nominal GDP", chart: "leader", art: ["globe-showing-americas", "ship", "yen-banknote"], accent: "#f4c430", tone: NAVY },
  "gdp-per-capita": { over: "The world's", a: "RICHEST", b: "COUNTRIES", under: "GDP per person", chart: "lollipop", art: ["ring", "sunglasses", "speedboat"], accent: "#7be495", tone: GREEN },
  happiness: { over: "The world's", a: "HAPPIEST", b: "COUNTRIES", under: "World Happiness Report life evaluations", chart: "rings", art: ["smiling-face-with-hearts", "balloon", "sunflower"], accent: "#ff5d73", tone: PLUM },
  inflation: { over: "Where prices rise fastest", a: "PRICE", b: "SHOCK", under: "Highest annual inflation", chart: "columns", art: ["shopping-cart", "receipt", "label"], accent: "#ff8a3d" },
  "internet-speed-fixed": { over: "The world's", a: "FASTEST", b: "BROADBAND", under: "Median fixed download speed", chart: "lollipop", art: ["laptop", "high-voltage", "electric-plug"], accent: "#62e8ff", tone: NAVY },
  "internet-speed-mobile": { over: "The world's", a: "FASTEST", b: "MOBILE DATA", under: "Median mobile download speed", chart: "lollipop", art: ["mobile-phone", "satellite-antenna", "racing-car"], accent: "#b78bff", tone: PLUM },
  "internet-users": { over: "The world's", a: "MOST", b: "CONNECTED", under: "Share of people using the internet", chart: "rings", art: ["globe-with-meridians", "computer-mouse", "keyboard"], accent: "#62e8ff", tone: NAVY },
  "largest-cities": { over: "The world's", a: "MEGA", b: "CITIES", under: "Largest urban areas by population", chart: "leader", art: ["round-pushpin", "bus", "motor-scooter"], accent: "#ff4d4d", tone: NAVY },
  "largest-companies": { over: "The world's", a: "CORPORATE", b: "GIANTS", under: "Largest companies by revenue", chart: "bars", art: ["briefcase", "package", "delivery-truck"], accent: "#f4c430" },
  "math-scores": { over: "PISA 2025", a: "MATH", b: "CHAMPIONS", under: "Mean mathematics score of 15-year-olds", chart: "bars", art: ["abacus", "triangular-ruler", "input-numbers"], accent: "#62b8ff", tone: NAVY },
  "military-spending": { over: "Countries carrying the heaviest", a: "MILITARY", b: "BURDEN", under: "Military spending as a share of GDP", chart: "leader", art: ["military-helmet", "shield", "military-medal"], accent: "#ffd34e", tone: NAVY },
  millionaires: { over: "Where the world's", a: "MILLIONAIRES", b: "LIVE", chart: "bars", art: ["dollar-banknote", "money-with-wings", "credit-card"], accent: "#7be495", tone: GREEN },
  "nobel-laureates": { over: "The countries with the most", a: "NOBEL", b: "LAUREATES", chart: "bubbles", art: ["trophy", "dna", "light-bulb"], accent: "#f4c430" },
  "oil-production": { over: "The world's", a: "OIL", b: "GIANTS", under: "Largest oil producers", chart: "bars", art: ["oil-drum", "droplet", "fire"], accent: "#e8a33d" },
  population: { over: "The world's", a: "MOST", b: "POPULOUS", under: "Countries by population", chart: "bubbles", art: ["globe-showing-asia-australia", "people-hugging", "busts-in-silhouette"], accent: "#ffc145", tone: PLUM },
  "pet-cat-ownership": { over: "Where people love", a: "CATS", b: "MOST", under: "Share of people with a cat at home", chart: "rings", art: ["cat", "yarn", "fish"], accent: "#d8451f", tone: CREAM },
  "pet-dog-ownership": { over: "Where people love", a: "DOGS", b: "MOST", under: "Share of people with a dog at home", chart: "rings", art: ["dog", "bone", "tennis"], accent: "#b5541c", tone: CREAM },
  "press-freedom-index": { over: "Where journalists work", a: "PRESS", b: "FREEDOM", under: "RSF World Press Freedom score", chart: "rings", art: ["newspaper", "studio-microphone", "fountain-pen"], accent: "#ff6b4a" },
  "qs-universities": { over: "QS 2027", a: "TOP", b: "UNIVERSITIES", under: "The world's highest-ranked universities", chart: "podium", art: ["graduation-cap", "books", "scroll"], accent: "#ffc934", tone: PLUM },
  "renewable-electricity": { over: "The world's", a: "GREENEST", b: "GRIDS", under: "Share of electricity from renewables", chart: "rings", art: ["sun", "leaf-fluttering-in-wind", "battery"], accent: "#7be495", tone: GREEN },
  "stock-market-cap": { over: "The world's", a: "STOCK", b: "MARKETS", under: "Largest by market capitalization", chart: "bubbles", art: ["bell", "crystal-ball", "money-mouth-face"], accent: "#4fe0ae", tone: NAVY },
  "tallest-buildings": { over: "The world's", a: "SKY", b: "HIGH", under: "Tallest completed buildings", chart: "leader", art: ["cloud", "airplane", "straight-ruler"], accent: "#62b8ff", tone: NAVY },
  "top-websites": { over: "The internet's", a: "MOST", b: "VISITED", under: "Websites by worldwide traffic rank", chart: "podium", art: ["desktop-computer", "magnifying-glass-tilted-right", "link"], accent: "#4f7cff", tone: NAVY },
  unemployment: { over: "Where work is scarcest", a: "JOBLESS", b: "RATES", under: "Highest unemployment rates", chart: "columns", art: ["clipboard", "hourglass-not-done", "calendar"], accent: "#ff8a3d" },
  gasoline: { over: "What drivers pay", a: "FUEL", b: "PRICES", under: "Gasoline price per liter in US dollars", chart: "columns", art: ["fuel-pump", "automobile", "key"], accent: "#2fbf71" },
};

const CATEGORY_TONES: Record<string, Pick<Spec, "accent" | "tone">> = {
  economy: { accent: "#f4c430", tone: GREEN },
  markets: { accent: "#4fe0ae", tone: NAVY },
  education: { accent: "#ffc934", tone: PLUM },
  tech: { accent: "#62e8ff", tone: NAVY },
  ai: { accent: "#c8a2ff", tone: PLUM },
  society: { accent: "#ff7a8a", tone: PLUM },
  entertainment: { accent: "#ff5d8f", tone: DARK },
  everyday: { accent: "#d8451f", tone: CREAM },
  energy: { accent: "#ffb300", tone: DARK },
  world: { accent: "#62b8ff", tone: NAVY },
};

/** Spare objects for generated (latest) posters: topic words first, then the category, then anything left. */
const KEYWORD_ART: [RegExp, string[]][] = [
  [/universit|school|student|education|proficiency|science|research/i, ["microscope", "test-tube", "brain", "open-book", "telescope", "pencil", "memo", "notebook"]],
  [/airport|runway|airline|flight/i, ["airplane-departure", "compass", "world-map"]],
  [/elevation|mountain|altitude/i, ["mountain", "sunrise-over-mountains", "compass"]],
  [/bank|deposit|loan|credit|account|financ/i, ["euro-banknote", "pound-banknote", "ledger", "magnet"]],
  [/health|hospital|life expectancy|disease|death/i, ["stethoscope", "pill", "anatomical-heart", "red-heart"]],
  [/\bai\b|artificial intelligence|chip|semiconductor|robot/i, ["robot", "brain", "puzzle-piece", "satellite"]],
  [/film|movie|box office|cinema/i, ["popcorn", "clapper-board", "movie-camera", "ticket"]],
  [/music|song|album|artist/i, ["guitar", "musical-notes", "ticket"]],
  [/game/i, ["video-game", "joystick", "puzzle-piece"]],
];
const CATEGORY_ART: Record<string, string[]> = {
  economy: ["euro-banknote", "pound-banknote", "ledger", "rock"],
  markets: ["pound-banknote", "euro-banknote", "ledger", "magnet"],
  education: ["microscope", "test-tube", "open-book", "telescope", "pencil", "memo", "notebook", "brain"],
  tech: ["satellite", "robot", "computer-disk", "joystick", "magnet", "gear"],
  ai: ["robot", "brain", "puzzle-piece", "computer-disk"],
  society: ["red-heart", "thinking-face", "anatomical-heart", "pill", "stethoscope"],
  entertainment: ["popcorn", "clapper-board", "movie-camera", "guitar", "musical-notes", "ticket", "video-game"],
  everyday: ["soap", "sponge", "basket", "roll-of-paper", "lotion-bottle", "teapot"],
  energy: ["gear", "magnet", "rock", "wood", "nut-and-bolt", "pick"],
  world: ["mountain", "compass", "world-map", "sailboat", "ferry", "train"],
};
const FALLBACK_ART = ["thinking-face", "puzzle-piece", "gear", "compass", "sailboat", "train", "ferry", "magnet", "rock", "wood", "teapot", "ticket"];

/** Title split into a white and an accent part for rankings without a hand-written spec; `used` keeps objects unique across posters. */
/** Chart for a generated poster: rings for percentages and bounded scores, a podium for rank lists, otherwise the next shape not yet used by another generated poster (no bubbles: close scores would draw equal circles). */
function derivedChart(r: Ranking, taken: Set<ChartKind>): ChartKind {
  if (r.unit === "Rank") return "podium";
  if (/%|\(0\s*[–-]\s*\d+\)/.test(r.unit) && !taken.has("rings")) return "rings";
  const kind = (["columns", "lollipop", "leader", "bars"] as ChartKind[]).find((k) => !taken.has(k)) ?? "bars";
  return kind;
}

function derivedSpec(r: Ranking, used: Set<string>, charts: Set<ChartKind>): Spec {
  const base = CATEGORY_TONES[r.category] ?? CATEGORY_TONES.world;
  const pool = [...KEYWORD_ART.filter(([re]) => re.test(r.title)).flatMap(([, a]) => a), ...(CATEGORY_ART[r.category] ?? []), ...FALLBACK_ART];
  const art = [...new Set(pool)].filter((a) => !used.has(a)).slice(0, 3) as Art;
  art.forEach((a) => used.add(a));
  const chart = derivedChart(r, charts);
  charts.add(chart);
  const clean = r.title.replace(/:?\s*Top \d+$/i, "").replace(/\s*\b(19|20)\d{2}\b/g, "").replace(/\s+/g, " ").trim();
  const by = clean.match(/^(.*?)\s+(by|in|per|of)\s+(.*)$/i);
  const head = by ? by[1] : clean;
  const words = head.split(" ");
  const cut = Math.max(1, Math.ceil(words.length / 2));
  return {
    ...base,
    chart,
    art,
    over: r.editionYear ? `${r.editionYear} edition` : undefined,
    a: words.slice(0, cut).join(" ").toUpperCase(),
    b: words.slice(cut).join(" ").toUpperCase(),
    under: by ? `${by[2][0].toUpperCase()}${by[2].slice(1)} ${by[3]}` : r.unit,
  };
}

/** Specs for every poster at once, so generated posters never reuse an object from another poster. */
export function allPosterSpecs(): Map<string, Spec> {
  const used = new Set(Object.values(SPECS).flatMap((s) => s.art));
  const specs = new Map(Object.entries(SPECS));
  const charts = new Set<ChartKind>();
  for (const r of latestHomeRankings(allRankings())) if (!specs.has(r.id)) specs.set(r.id, derivedSpec(r, used, charts));
  return specs;
}

export const posterSpec = (r: Ranking): Spec | undefined => SPECS[r.id] ?? (isPopularRanking(r.id) ? undefined : allPosterSpecs().get(r.id));

/** `/ranking/<id>/poster?v=<hash>` for rankings that have a poster; the hash changes with the design or the data. */
export function posterUrl(r: Ranking): string | undefined {
  const spec = posterSpec(r);
  if (!spec) return undefined;
  const v = createHash("sha1").update(JSON.stringify([POSTER_STYLE, spec, r.updatedAt, r.items.length])).digest("hex").slice(0, 10);
  return `/ranking/${r.id}/poster?v=${v}`;
}
