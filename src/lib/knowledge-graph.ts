import type { Ranking } from "./types";
import { classifySemantics, LOW_CONFIDENCE } from "./semantics.ts";
import { relationBetween } from "./recommended-rankings.ts";
import { compareRankings } from "./ranking-correlations.ts";
import { THEMES } from "./themes.ts";
import { isCountryList } from "./entity.ts";

// Dataset Knowledge Graph. AllRanks' datasets as typed nodes and relations, built from what is already known about each
// ranking (no graph database: the relations are computed from the JSON files and the semantic classifier, and exported as a
// file by `npm run graph:export`). Conceptual edges (what a dataset is about) and statistical edges (how two datasets move
// together) are kept apart, and every statistical edge records its basis: the period(s) and the number of shared countries.

export type NodeType = "dataset" | "semantic-type" | "category" | "source" | "period" | "unit" | "country" | "theme";
export type Relation =
  | "measures" | "belongs_to" | "sourced_from" | "measured_in" | "valid_during" | "observed_in" | "part_of"
  // Conceptual (src/lib/recommended-rankings.ts relationBetween)
  | "per_person_view_of" | "contextualizes" | "contrasts_with" | "comparable_with" | "complements" | "related_to"
  // Statistical
  | "correlated_with" | "shares_entities_with";

export type Edge = { from: string; to: string; rel: Relation; kind: "structural" | "conceptual" | "statistical"; reason?: string;
  /** Statistical edges: what the number was computed on. */
  basis?: { periods: [string, string]; n: number; rho?: number; overlap?: number } };

const node = (type: NodeType, id: string) => `${type}:${id}`;
const period = (r: Ranking) => String(r.asOf ?? r.year);

/** The structural edges of one dataset: what it measures, where it belongs, its source, unit, period, themes and countries. */
export function structuralEdges(r: Ranking): Edge[] {
  const d = node("dataset", r.id), s = classifySemantics(r);
  const edges: Edge[] = [
    { from: d, to: node("semantic-type", s.type), rel: "measures", kind: "structural" },
    { from: d, to: node("category", r.category), rel: "belongs_to", kind: "structural" },
    { from: d, to: node("source", r.source.name), rel: "sourced_from", kind: "structural" },
    { from: d, to: node("unit", r.unit), rel: "measured_in", kind: "structural" },
    { from: d, to: node("period", period(r)), rel: "valid_during", kind: "structural" },
  ];
  for (const t of THEMES) if (t.rankingIds.includes(r.id)) edges.push({ from: d, to: node("theme", t.id), rel: "part_of", kind: "structural" });
  if (r.scope) edges.push({ from: d, to: node("country", r.scope), rel: "observed_in", kind: "structural" });
  else if (!r.entityType) for (const c of new Set(r.items.flatMap((i) => (i.country ? [i.country] : [])))) edges.push({ from: d, to: node("country", c), rel: "observed_in", kind: "structural" });
  return edges;
}

/** Edges between two datasets: the conceptual relation (if any), the rank correlation and the shared countries (if comparable). */
export function pairEdges(a: Ranking, b: Ranking): Edge[] {
  const out: Edge[] = [];
  const from = node("dataset", a.id), to = node("dataset", b.id);
  const rel = relationBetween(a, b);
  if (rel && rel.relation !== "popular") out.push({ from, to, rel: rel.relation as Relation, kind: "conceptual", reason: rel.reason });
  const corr = compareRankings(a, b);
  if (corr) {
    out.push({ from, to, rel: "correlated_with", kind: "statistical", basis: { periods: [period(a), period(b)], n: corr.count, rho: Math.round(corr.rho * 1000) / 1000 } });
  }
  if (isCountryList(a) && isCountryList(b)) {
    const ca = new Set(a.items.flatMap((i) => (i.country ? [i.country] : [])));
    const shared = b.items.filter((i) => i.country && ca.has(i.country)).length;
    const overlap = ca.size ? shared / Math.max(ca.size, b.items.length) : 0;
    if (shared >= 20 && overlap >= 0.8) out.push({ from, to, rel: "shares_entities_with", kind: "statistical", basis: { periods: [period(a), period(b)], n: shared, overlap: Math.round(overlap * 100) / 100 } });
  }
  return out;
}

/** The graph over a set of datasets (pairwise edges only among them; structural edges for each). */
export function buildGraph(rankings: Ranking[]) {
  const edges: Edge[] = rankings.flatMap(structuralEdges);
  const usable = rankings.filter((r) => classifySemantics(r).confidence >= LOW_CONFIDENCE);
  for (let i = 0; i < usable.length; i++) for (let j = 0; j < usable.length; j++) {
    if (i === j) continue;
    // Conceptual relations are directional (price → income "contextualizes"); statistical ones are stored once per pair.
    for (const e of pairEdges(usable[i], usable[j])) if (e.kind === "conceptual" || i < j) edges.push(e);
  }
  const nodes = new Map<string, NodeType>();
  for (const e of edges) for (const id of [e.from, e.to]) nodes.set(id, id.slice(0, id.indexOf(":")) as NodeType);
  return { nodes: [...nodes].map(([id, type]) => ({ id, type })), edges };
}

/** Neighbours of one dataset in a built graph, grouped by relation, for pages and theme reports. */
export function neighbours(graph: ReturnType<typeof buildGraph>, id: string) {
  const me = node("dataset", id);
  const out = new Map<Relation, Edge[]>();
  for (const e of graph.edges) if ((e.from === me || (e.to === me && e.kind === "statistical")) && e.to.startsWith("dataset:") && e.from.startsWith("dataset:")) {
    out.set(e.rel, [...(out.get(e.rel) ?? []), e]);
  }
  return out;
}
