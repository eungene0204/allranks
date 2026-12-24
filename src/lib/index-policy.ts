// Which ranking pages ask to be indexed. Excluded pages stay reachable and linked (noindex, follow) and leave the sitemap.
import { classifySemantics } from "./semantics.ts";
import type { Ranking } from "./types";

export type NoindexReason = "database-code" | "subgroup-slice" | "not-comparable" | "yes-no" | "ties" | "stale" | "thin" | "duplicate-metric" | "trivia";

/** Headline indicators among the bulk-imported `wbx-` database codes: ones a person would search for by name. */
const HEADLINE_CODES = new Set(["wbx-hd-hci-ovrl", "wbx-hd-hci-eyrs", "wbx-hd-hci-hlos", "wbx-lp-lpi-ovrl-rk", "wbx-sg-gen-mnst-zs",
  "wbx-nw-tow-pc-cd", "wbx-nw-hca-pc-cd", "wbx-se-sec-cmpt-lo-zs", "wbx-ag-lnd-pfls-ha", "wbx-birth-reg", "wbx-sl-isv-ifrm-na-zs"]);

/** Why the page should not be indexed, or null when it should. Hand-verified rankings are always indexed. */
export function noindexReason(r: Ranking): NoindexReason | null {
  if (r.source.kind === "manual" || r.source.kind === "agent") return null;
  if (/-by-elevation$/.test(r.id)) return "trivia";
  if (/^(OpenAlex|OurAirports|GeoNames)/.test(r.source.name)) {
    if (/-(research-citations|research-i10-index|recent-research-citedness)$/.test(r.id)) return "duplicate-metric";
    return r.items.length < 10 ? "thin" : null;
  }
  if (!/^(wb|wbx|wdi)-/.test(r.id)) return null;
  const headline = HEADLINE_CODES.has(r.id);
  if (r.id.startsWith("wbx-") && !headline) return "database-code";
  // One sex's share of an indicator; "firms with female participation" is a topic of its own, not a slice.
  if (!r.id.startsWith("wb-firms-") && (/-(fe)?male(-|$)|-(fe|ma)(-ne)?-zs$/.test(r.id) || /,\s*(fe)?male\b/i.test(r.title))) return "subgroup-slice";
  const { type } = classifySemantics(r);
  if (type === "local-currency-amount" || /\bLCU\b|base year varies/i.test(`${r.title} ${r.unit}`)) return "not-comparable";
  if (type === "binary-indicator") return "yes-no";
  const values = r.items.map((item) => item.value);
  if (values.length >= 20 && (new Set(values).size <= 5 || values.filter((v) => v === values[0]).length > values.length * 0.2)) return "ties";
  return r.year <= 2020 && !headline ? "stale" : null;
}

export const isIndexable = (r: Ranking) => noindexReason(r) === null;
