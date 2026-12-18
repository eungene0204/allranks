import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { selectRecommendations, type RecommendationIndex } from "../src/lib/recommended-rankings.ts";
import type { Ranking } from "../src/lib/types.ts";
const rankings = readdirSync("data/rankings").filter(f=>f.endsWith(".json")).map(f=>JSON.parse(readFileSync(`data/rankings/${f}`,"utf8")) as Ranking);
const publicRankings=rankings.filter(r=>r.source.verified!==false && (!["manual","agent"].includes(r.source.kind)||r.source.verified===true));
const file=JSON.parse(readFileSync("src/generated/ranking-recommendations.json","utf8")) as {index:RecommendationIndex};
const byId=new Map(publicRankings.map(r=>[r.id,r]));
test("index contains only public rankings and stable unique candidates",()=>{
  assert.equal(Object.keys(file.index).length,byId.size);
  for(const [id,candidates] of Object.entries(file.index)){
    assert(byId.has(id));
    assert.equal(new Set(candidates.map(c=>c.id)).size,candidates.length,id);
    for(const candidate of candidates){
      assert(candidate.id!==id && byId.has(candidate.id) && candidate.reason,id);
      assert(Number.isFinite(candidate.score));
    }
    const picks=selectRecommendations(byId.get(id)!,publicRankings,file.index,[],8);
    assert(picks.length<=8);
    assert.deepEqual(picks.map(p=>p.ranking.id),selectRecommendations(byId.get(id)!,publicRankings,file.index,[],8).map(p=>p.ranking.id));
  }
});
test("specific topic and context candidates, excluding unrelated purchasing power",()=>{
  const picks=(id:string)=>selectRecommendations(byId.get(id)!,publicRankings,file.index,[],8).map(p=>p.ranking.id);
  const compute=picks("ai-compute-capacity");
  assert(compute.includes("ai-supercomputers") && compute.includes("ai-cluster-power"));
  assert(!compute.includes("gdp-ppp"));
  const price=picks("big-mac");
  assert(price.includes("inflation") && price.some(id=>id.includes("gdp-per-capita")));
  const airports=picks("ae-airports-by-elevation");
  assert(airports.every(id=>!id.includes("research")));
  const excluded=selectRecommendations(byId.get("big-mac")!,publicRankings,file.index,price,8);
  assert(excluded.every(p=>!price.includes(p.ranking.id)));
});

import { pairedMeasure } from "../src/lib/paired-measures.ts";
test("matched measures calculate paired differences on the same period and unit",()=>{
  const literacy=pairedMeasure(byId.get("in-literacy-rate-2011")!,id=>byId.get(id))!;
  assert.equal(literacy.count,35);
  assert.equal(literacy.median,7);
  assert.equal(literacy.leading.name,"Rajasthan");
  assert.equal(literacy.leading.difference,14);
  const banks=pairedMeasure(byId.get("wbx-gfdd-ei-09")!,id=>byId.get(id))!;
  assert.equal(banks.count,135);
  assert(Math.abs(banks.median-.228)<1e-9);
  assert.equal(banks.leading.name,"Zimbabwe");
  assert.equal(pairedMeasure(byId.get("in-literacy-rate-2011")!,id=>id.includes("female")?{...byId.get(id)!,year:2012}:byId.get(id)),undefined);
});
