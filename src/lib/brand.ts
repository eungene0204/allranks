/**
 * AllRanks look & feel for assets that leave the site (share cards, embeds, OG images).
 * Pages use the CSS variables in globals.css; images and iframes cannot, so they read these
 * constants. Keep the two in step: accent = --accent, ink/paper = the warm card palette.
 * Rules and rationale: docs/brand-style-guide.md.
 */
export const BRAND = {
  name: "AllRanks",
  domain: "allranks.world",
  paper: "#faf6ef",
  ink: "#202020",
  muted: "#5c5a55",
  line: "#ded9d1",
  track: "#efe8dc",
  accent: "#e4572e",
  accentInk: "#b83c18",
  negative: "#2a78d6",
  /** Bars and marks the headline does not name. */
  gray: "#c9c2b6",
} as const;

/** Share-card sizes: wide for link previews, square and portrait (4:5) for feeds, story (9:16) for stories/shorts. */
export const CARD_FORMATS = {
  wide: { width: 1200, height: 630, rows: 6, label: "Wide 1200×630" },
  square: { width: 1080, height: 1080, rows: 8, label: "Square 1:1" },
  portrait: { width: 1080, height: 1350, rows: 11, label: "Portrait 4:5" },
  story: { width: 1080, height: 1920, rows: 20, label: "Story 9:16" },
} as const;

export type CardFormat = keyof typeof CARD_FORMATS;
export const CARD_TEMPLATES = ["bars", "leader"] as const;
export type CardTemplate = (typeof CARD_TEMPLATES)[number];

export const cardFormat = (raw: string | null): CardFormat =>
  raw === "square" || raw === "portrait" || raw === "story" ? raw : "wide";
export const cardTemplate = (raw: string | null): CardTemplate => (raw === "leader" ? "leader" : "bars");

/** Rank numbers: the accent only on the entries the headline names, so the eye goes straight to them. */
export const rankColor = (hl: boolean) => (hl ? BRAND.accentInk : BRAND.muted);
