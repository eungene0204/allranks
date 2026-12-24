import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import type { Ranking } from "../src/lib/types";

const dir = mkdtempSync(path.join(os.tmpdir(), "allranks-history-"));
mkdirSync(dir, { recursive: true });
process.env.ALLRANKS_HISTORY_DIR = dir;
// Rendering must never wait on a publisher: any network call fails the test.
globalThis.fetch = () => { throw new Error("network call during render"); };

const ranking = (id: string) => ({
  id, order: "desc", year: 2025, decimals: 1,
  source: { kind: "api", name: "World Bank", url: "https://data.worldbank.org/indicator/SP.POP.TOTL" },
  items: [["South Korea", "KR"], ["Japan", "JP"], ["United States", "US"]].map(([name, country], i) => ({ name, country, value: 30 - i * 10 })),
}) as unknown as Ranking;
const year = (kr: number, jp: number, us: number) => ({ KR: kr, JP: jp, US: us, CN: 1, IN: 2, FR: 3, DE: 4, GB: 5, IT: 6, BR: 7 });
writeFileSync(path.join(dir, "stored.json.gz"), gzipSync(JSON.stringify({
  source: "https://api.worldbank.org/v2/example", byYear: { 2024: year(10, 40, 20), 2025: year(30, 20, 10) },
})));

const { getRankingHistory, supportsHistory } = await import("../src/lib/ranking-history.ts");

test("yearly history is read from the stored series without calling the publisher", async () => {
  const history = await getRankingHistory(ranking("stored"), "KR");
  assert.deepEqual(history?.points.map((p) => [p.year, p.value, p.rank]), [[2024, 10, 3], [2025, 30, 1]]);
  assert.equal(history?.source, "https://api.worldbank.org/v2/example");
});

test("a ranking without a stored series offers no history section", async () => {
  assert.equal(supportsHistory(ranking("not-stored")), false);
  assert.equal(await getRankingHistory(ranking("not-stored"), "KR"), null);
});
