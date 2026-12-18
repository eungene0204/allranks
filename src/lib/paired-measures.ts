import type { Ranking } from "./types";
import { medianOf } from "./insight-engine.ts";

/** Distinct indicators that look alike in text, but measure different populations.
 * Only compare their original stored, matched observations, in percentage points. */
const PAIRS = [
  { a:"in-literacy-rate-2011", b:"in-female-literacy-rate-2011", heading:"Overall and female literacy in the same states and territories",
    aLabel:"Overall literacy", bLabel:"Female literacy", unit:"percent", key:"name",
    methodology:"https://censusindia.gov.in/nada/index.php/catalog/6191/study-description",
    limits:"Both measures use the Census 2011 population aged seven or above. Overall literacy includes females; the difference is not the male–female literacy gap. These are rounded stored rates and the median gives each listed state or territory equal weight." },
  { a:"wbx-gfdd-ei-09", b:"wbx-gfdd-ei-05", heading:"Bank return on assets before and after tax",
    aLabel:"Before tax", bLabel:"After tax", unit:"%", key:"country",
    methodology:"https://databank.worldbank.org/metadataglossary/global-financial-development/series/~/home",
    limits:"The World Bank source definitions aggregate bank-level data to countries and note that the banks used may differ between indicators. A difference between the two stored ratios therefore does not estimate the tax burden or prove a tax effect. The median gives each matched economy equal weight." },
] as const;
export function pairedMeasure(r: Ranking, getRanking: (id:string)=>Ranking|undefined) {
  const pair=PAIRS.find(p=>p.a===r.id||p.b===r.id);
  if (!pair) return;
  const a=getRanking(pair.a), b=getRanking(pair.b);
  if (!a || !b || a.year!==b.year || a.asOf!==b.asOf || a.scope!==b.scope || a.unit!==pair.unit || b.unit!==pair.unit || !a.source.url || !b.source.url) return;
  const index=(table:Ranking)=>{
    const map=new Map<string,{name:string,value:number}>();
    for(const row of table.items){
      const key=row[pair.key];
      if(!key || !Number.isFinite(row.value) || map.has(key)) return;
      map.set(key,row);
    }
    return map;
  };
  const left=index(a),right=index(b);
  if(!left||!right)return;
  const rows=[...left].flatMap(([key,item])=>right.has(key)?[{name:item.name,a:item.value,b:right.get(key)!.value,difference:item.value-right.get(key)!.value}]:[]);
  if(rows.length<10||rows.length/left.size<.8||rows.length/right.size<.8)return;
  const sorted=[...rows].sort((x,y)=>y.difference-x.difference||x.name.localeCompare(y.name));
  const leading=sorted[0], tied=sorted.filter(row=>Math.abs(row.difference-leading.difference)<1e-9);
  return { ...pair,a,b,period:String(a.asOf??a.year),count:rows.length,leftTotal:left.size,rightTotal:right.size,median:medianOf(rows.map(row=>row.difference)),leading,tied };
}
