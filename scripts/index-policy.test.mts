import assert from "node:assert/strict";
import { test } from "node:test";
import type { Ranking } from "../src/lib/types";
import { noindexReason } from "../src/lib/index-policy.ts";

const countries = [["South Korea", "KR"], ["Japan", "JP"], ["United States", "US"], ["China", "CN"], ["India", "IN"], ["France", "FR"], ["Germany", "DE"], ["United Kingdom", "GB"], ["Italy", "IT"], ["Brazil", "BR"], ["Canada", "CA"], ["Spain", "ES"]];
const ranking = (over: Partial<Ranking> & { values?: number[] } = {}) => {
  const { values, ...rest } = over;
  return {
    id: "wb-example", title: "Internet users", unit: "%", desc: "", short: "Internet users", prefix: "", suffix: "%", category: "technology", order: "desc", year: 2025, decimals: 1,
    source: { kind: "api", name: "World Bank Open Data", url: "https://data.worldbank.org/indicator/IT.NET.USER.ZS" },
    items: (values ?? countries.map((_, i) => 90 - i)).map((value, i) => ({ name: countries[i % countries.length][0], country: countries[i % countries.length][1], value })),
    ...rest,
  } as Ranking;
};
const openAlex = { kind: "api" as const, name: "OpenAlex, institutional Publications", url: "https://openalex.org" };

test("a comparable country ranking stays indexed", () => assert.equal(noindexReason(ranking()), null));

test("hand-verified rankings stay indexed whatever their shape", () => {
  const source = { kind: "manual" as const, name: "Publisher", url: "https://example.org", verified: true };
  assert.equal(noindexReason(ranking({ id: "female-ceos", title: "Female chief executives", values: [3, 2, 1], source })), null);
});

test("auto-generated database codes are excluded except headline indicators", () => {
  assert.equal(noindexReason(ranking({ id: "wbx-nw-nca-mmol-pc" })), "database-code");
  assert.equal(noindexReason(ranking({ id: "wbx-hd-hci-ovrl", year: 2020 })), null);
});

test("sex slices of a World Bank indicator are excluded", () => {
  assert.equal(noindexReason(ranking({ id: "wb-vulnerable-employment-female", title: "Vulnerable employment, female" })), "subgroup-slice");
  assert.equal(noindexReason(ranking({ id: "wb-firms-with-female-participation-in-ownership", title: "Firms with female participation in ownership" })), null);
});

test("local-currency amounts cannot be compared between countries", () => {
  assert.equal(noindexReason(ranking({ id: "wdi-fm-lbl-bmny-cn", title: "Broad money (current LCU)", unit: "current LCU" })), "not-comparable");
});

test("World Bank lists that mostly tie at the top or are years old are excluded", () => {
  assert.equal(noindexReason(ranking({ values: [1, 1, 1, 1, 1, 1, 1, 1, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1, 1, 1].map((v) => (v === 1 ? 100 : v)) })), "ties");
  assert.equal(noindexReason(ranking({ year: 2020 })), "stale");
});

test("generated per-country lists with few entries or a near-duplicate metric are excluded", () => {
  assert.equal(noindexReason(ranking({ id: "bh-cities", title: "Largest cities in Bahrain", source: { ...openAlex, name: "GeoNames, cities with more than 15,000 inhabitants" }, values: [3, 2, 1] })), "thin");
  assert.equal(noindexReason(ranking({ id: "ae-research-i10-index", title: "UAE research i10-index", source: openAlex })), "duplicate-metric");
  assert.equal(noindexReason(ranking({ id: "ae-research-h-index", title: "UAE research h-index", source: openAlex })), null);
  assert.equal(noindexReason(ranking({ id: "am-cities-by-elevation", title: "Highest cities in Armenia", source: openAlex })), "trivia");
});

test("distinct cross-country indicators are eligible despite their import code or sex suffix", () => {
  for (const id of ["wbx-gfdd-ai-25", "wbx-ag-lnd-frls-ha", "wb-labor-force-participation-rate-female"]) {
    assert.equal(noindexReason(ranking({ id })), null, id);
  }
});

test("high-altitude city comparisons require at least 30 cities and a peak of 3,000 metres", () => {
  const cities = (count: number, peak: number) => ranking({
    id: "pe-cities-by-elevation",
    source: { ...openAlex, name: "GeoNames" },
    values: Array.from({ length: count }, (_, i) => peak - i),
  });
  assert.equal(noindexReason(cities(30, 3000)), null);
  assert.equal(noindexReason(cities(29, 3000)), "trivia");
  assert.equal(noindexReason(cities(30, 2999)), "trivia");
});
