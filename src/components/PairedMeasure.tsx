import Link from "next/link";
import { getRanking } from "@/lib/data";
import { pairedMeasure } from "@/lib/paired-measures";
import { formatValue } from "@/lib/format";
import type { Ranking } from "@/lib/types";

export default function PairedMeasure({ranking}:{ranking:Ranking}) {
  const result=pairedMeasure(ranking,getRanking);
  if(!result)return null;
  const points=(value:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:3,minimumFractionDigits:0}).format(value);
  const {a,b,heading,aLabel,bLabel,leading,tied,count,leftTotal,rightTotal,period,median,limits}=result;
  if (ranking.id===b.id) return <p className="source"><Link href={`/ranking/${a.id}#matched-measures-title`} prefetch={false}>Compare the matched sample: {heading} →</Link></p>;
  return <section className="ranking-reading" aria-labelledby="matched-measures-title">
    <h2 id="matched-measures-title">{heading}</h2>
    <p>Across {count} matched {a.scope?"states and territories":"countries and territories"} in {period} ({leftTotal} listed in {aLabel.toLowerCase()}, {rightTotal} in {bLabel.toLowerCase()}), the median difference, {aLabel.toLowerCase()} minus {bLabel.toLowerCase()}, is <strong>{points(median)} percentage points</strong>.</p>
    <p>{tied.length===1?leading.name:`${tied.slice(0,3).map(row=>row.name).join(", ")}${tied.length>3?` and ${tied.length-3} more`:""}`} {tied.length===1?"has":"share"} the largest difference of {points(leading.difference)} percentage points. {tied.length===1 && <>{aLabel}: {formatValue(a,leading.a)}. {bLabel}: {formatValue(b,leading.b)}.</>}</p>
    <p>{limits} Missing observations are excluded.</p>
    <p>Compare the original rankings: <Link href={`/ranking/${a.id}`} prefetch={false}>{a.title}</Link> · <Link href={`/ranking/${b.id}`} prefetch={false}>{b.title}</Link>.</p>
    <p className="source">Sources: <a href={a.source.url}>{a.source.name}</a>{a.source.url!==b.source.url && <> · <a href={b.source.url}>{b.source.name}</a></>} · <a href={result.methodology}>Publisher definitions</a>.</p>
  </section>;
}
