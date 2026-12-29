import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { classifySemantics } from "../src/lib/semantics.ts";

function ranking(id: string): Parameters<typeof classifySemantics>[0] {
  return JSON.parse(readFileSync(new URL(`../data/rankings/${id}.json`, import.meta.url), "utf8"));
}

test("tree cover loss is an area measured over a year", () => {
  const semantics = classifySemantics(ranking("wbx-ag-lnd-frls-ha"));
  assert.equal(semantics.type, "geographic-area");
  assert.equal(semantics.stockOrFlow, "flow");
});

test("primary forest loss uses the World Bank hectare unit", () => {
  assert.equal(ranking("wbx-ag-lnd-pfls-ha").unit, "hectares");
});
