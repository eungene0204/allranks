// Exports the Dataset Knowledge Graph (src/lib/knowledge-graph.ts) for the editorial pool — popular rankings, theme rankings and
// curated pairs, plus every world ranking in their categories with a confident semantic type — to reports/knowledge-graph.json.
// Run: npm run graph:export. The site does not read the file; it is the audit trail of relations used by recommendations,
// theme reports and cross-dataset insights.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { Ranking } from "../src/lib/types.ts";
import { buildGraph } from "../src/lib/knowledge-graph.ts";
import { isPopularRanking } from "../src/lib/home-rankings.ts";
import { THEMES } from "../src/lib/themes.ts";
import { RANK_PAIRS } from "../src/lib/rank-pair-list.ts";

const read = <T,>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const isPublic = (r: Ranking) => r.source.verified !== false && (!["manual", "agent"].includes(r.source.kind) || r.source.verified === true);
const rankings = readdirSync("data/rankings").filter((f) => f.endsWith(".json")).map((f) => read<Ranking>(`data/rankings/${f}`)).filter(isPublic);
const editorial = new Set([...THEMES.flatMap((t) => t.rankingIds), ...RANK_PAIRS.flatMap((p) => [p.a, p.b])]);
const pool = rankings.filter((r) => !r.scope && (isPopularRanking(r.id) || editorial.has(r.id) || !/^(?:wbx?|wdi)-/.test(r.id)));
const started = Date.now();
const graph = buildGraph(pool);
const count = (k: (e: (typeof graph.edges)[number]) => string) => Object.fromEntries([...graph.edges.reduce((m, e) => m.set(k(e), (m.get(k(e)) ?? 0) + 1), new Map<string, number>())].sort());
writeFileSync("reports/knowledge-graph.json", JSON.stringify({
  generatedAt: new Date().toISOString().slice(0, 10),
  datasets: pool.length,
  nodes: graph.nodes.length,
  edges: graph.edges.length,
  byRelation: count((e) => e.rel),
  byKind: count((e) => e.kind),
  // Stored: conceptual edges and strong correlations (|ρ| ≥ 0.7). Structural and shared-country edges are counted above and
  // derivable from each JSON file, so they are not repeated here.
  relations: graph.edges.filter((e) => e.kind === "conceptual" || (e.rel === "correlated_with" && Math.abs(e.basis?.rho ?? 0) >= 0.7))
    .map((e) => JSON.stringify(e)),
}, null, 1).replace(/"(\{\\"from.*?)"(,?)$/gm, (_, x: string, c: string) => JSON.parse(`"${x}"`) + c) + "\n");
console.log(`Knowledge graph: ${pool.length} datasets, ${graph.nodes.length} nodes, ${graph.edges.length} edges in ${Date.now() - started} ms → reports/knowledge-graph.json`);
