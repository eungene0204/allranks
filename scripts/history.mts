// Stores each ranking's yearly series in data/history/<id>.json.gz so that pages never call a publisher.
// Usage:  node --import ./scripts/lib/ts-register.mjs scripts/history.mts [ranking-id ...] [--missing] [--jobs N]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { hasAnnualSource } from "../src/lib/annual-source.ts";
import type { Ranking } from "../src/lib/types";
import { fetchAnnualSeries } from "./lib/annual-series.mts";

const args = process.argv.slice(2);
const jobs = args.includes("--jobs") ? Number(args[args.indexOf("--jobs") + 1]) : 6;
const ids = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--jobs");
const out = path.join(process.cwd(), "data/history");
mkdirSync(out, { recursive: true });

const queue = readdirSync("data/rankings").filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(path.join("data/rankings", f), "utf8")) as Ranking)
  .filter((r) => (!ids.length || ids.includes(r.id)) && hasAnnualSource(r))
  .filter((r) => !args.includes("--missing") || !existsSync(path.join(out, `${r.id}.json.gz`)));
const total = queue.length;
let stored = 0, unmatched = 0;
const failed: string[] = [];

async function worker() {
  for (let r; (r = queue.shift()); ) {
    try {
      const series = await fetchAnnualSeries(r);
      if (!series) { unmatched++; continue; }
      const byYear = Object.fromEntries([...series.byYear].sort(([a], [b]) => a - b).map(([year, values]) => [year, Object.fromEntries([...values].sort())]));
      writeFileSync(path.join(out, `${r.id}.json.gz`), gzipSync(JSON.stringify({ source: series.source, byYear })));
      stored++;
    } catch (error) {
      failed.push(`${r.id}: ${(error as Error).message}`);
    }
    const done = stored + unmatched + failed.length;
    if (done % 100 === 0) console.log(`${done}/${total}`);
  }
}
await Promise.all(Array.from({ length: jobs }, worker));
// A failed source keeps its previous file; the next run tries again.
console.log(`history: ${stored} stored, ${unmatched} without a comparable series, ${failed.length} failed (of ${total})`);
for (const line of failed) console.log(`✗ ${line}`);
