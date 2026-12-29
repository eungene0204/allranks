import assert from "node:assert/strict";
import { test } from "node:test";
import { CATEGORIES } from "../src/lib/categories.ts";
import { categoryRankings, directoryTopics } from "../src/lib/directory.ts";
import { isIndexable } from "../src/lib/index-policy.ts";

test("category and topic lists put sitemap rankings before excluded rankings across page boundaries", () => {
  const lists = [
    ...CATEGORIES.map(category => categoryRankings(category.id)),
    ...directoryTopics().map(topic => topic.rankings),
  ];
  for (const list of lists) {
    const firstExcluded = list.findIndex(ranking => !isIndexable(ranking));
    if (firstExcluded < 0) continue;
    const misplaced = list.slice(firstExcluded).find(isIndexable);
    assert.equal(misplaced?.id, undefined, `Indexable ranking after ${list[firstExcluded].id}`);
  }
});
