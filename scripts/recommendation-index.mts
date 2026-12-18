import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { buildRecommendationIndex } from "../src/lib/recommended-rankings.ts";
import type { Ranking } from "../src/lib/types.ts";

const files = readdirSync("data/rankings").filter(name=>name.endsWith(".json")).sort();
const source = createHash("sha256");
for (const file of ["scripts/recommendation-index.mts","src/lib/recommended-rankings.ts","src/lib/semantics.ts","src/lib/home-rankings.ts","src/lib/entity.ts","src/lib/themes.ts","data/countries.json"]) source.update(readFileSync(file));
const rankings: Ranking[]=[];
for (const file of files) {
  const raw=readFileSync(`data/rankings/${file}`,"utf8");
  const r: Ranking=JSON.parse(raw);
  if (r.source.verified===false || (["manual","agent"].includes(r.source.kind) && r.source.verified!==true)) continue;
  source.update(raw);
  rankings.push(r.id==="internet-users"?{...r,title:"Internet Use by Country"}:r);
}
const hash=source.digest("hex");
const file="src/generated/ranking-recommendations.json";
if (!existsSync(file) || JSON.parse(readFileSync(file,"utf8")).hash!==hash) {
  const index=buildRecommendationIndex(rankings);
  mkdirSync("src/generated",{recursive:true});
  writeFileSync(file,JSON.stringify({hash,index})+"\n");
  console.log(`Recommendation index: ${Object.keys(index).length} rankings; ${Object.values(index).filter(v=>v.length>=8).length} with at least eight candidates`);
}
