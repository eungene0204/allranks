import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";
import { CATEGORIES } from "@/lib/categories";
import { allRankings } from "@/lib/data";
import { categoryTopics, topicPath } from "@/lib/directory";
import { pageMetadata, pageSchema } from "@/lib/seo";

export const metadata = pageMetadata("All rankings directory", "Browse AllRanks datasets by subject, country and reference period. Find rankings and related analysis in a lightweight directory.", "/directory");
export default function DirectoryPage() {
  const rankings = allRankings();
  return <>
    <JsonLd data={{ "@context": "https://schema.org", ...pageSchema("/directory", "All rankings directory", "CollectionPage") }} />
    <div className="page-head"><Breadcrumbs items={[{name:"All rankings directory", path:"/directory"}]} />
      <h1>All rankings directory</h1><p>Explore {rankings.length.toLocaleString("en-US")} published rankings by subject or country. Each ranking includes its reference period, data and original sources.</p>
    </div>
    <section className="directory-grid" aria-label="Ranking subjects">
      {CATEGORIES.map(category => <section key={category.id} className="directory-group">
        <h2><Link href={`/category/${category.id}`} prefetch={false}>{category.icon} {category.name}</Link></h2>
        <p>{category.blurb}</p>
        <ul>{categoryTopics(category.id).map(topic => <li key={topic.id}><Link href={topicPath(topic)} prefetch={false}>{topic.name}</Link> <span className="muted">({topic.rankings.length})</span></li>)}</ul>
        <Link href={`/category/${category.id}`} prefetch={false}>Browse {category.name.toLowerCase()} rankings →</Link>
      </section>)}
      <section className="directory-group"><h2><Link href="/directory/countries" prefetch={false}>Countries and territories</Link></h2><p>World rankings by country and rankings of places within each country.</p></section>
      <section className="directory-group"><h2><Link href="/themes" prefetch={false}>Themes and analysis</Link></h2><ul><li><Link href="/columns">Columns</Link></li><li><Link href="/guides">Reading guides</Link></li><li><Link href="/charts">Charts</Link></li></ul></section>
    </section>
  </>;
}
