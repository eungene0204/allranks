import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allRankings } from '../src/lib/data.ts';
import { rankingCorrelations } from '../src/lib/ranking-correlations.ts';
import { recommendedComparisons, recommendedRankingComparisons } from '../src/lib/comparison-score.ts';

// Compare the early subject filter to the full existing comparison pipeline, including exact
// values, common factors, scatter points, ties, and lead-card ordering.
test('early comparison filtering preserves the full recommendation output', () => {
  const rankings = allRankings();
  const byId = new Map(rankings.map(r => [r.id, r]));
  for (const id of ['population', 'gdp-nominal', 'happiness', 'wbx-gfdd-ai-01', 'eu-renewable-energy-share-2025']) {
    const r = byId.get(id)!;
    assert.ok(r, id);
    const expected = recommendedComparisons(r, rankingCorrelations(r, rankings), key => byId.get(key));
    assert.deepEqual(recommendedRankingComparisons(r, rankings, key => byId.get(key)), expected, id);
  }
});
