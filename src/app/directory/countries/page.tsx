import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import JsonLd from "@/components/JsonLd";
import { directoryCountries } from "@/lib/directory";
import { pageMetadata, pageSchema } from "@/lib/seo";

const path = "/directory/countries";
export const metadata = pageMetadata("Country rankings directory", "Find country and territory rankings by geographic region, including global comparisons and local rankings.", path);
export default function CountriesDirectory() {
  const groups = Map.groupBy(directoryCountries(), country => country.region || "Other territories");
  return <>
    <JsonLd data={{ "@context": "https://schema.org", ...pageSchema(path, "Country rankings directory", "CollectionPage") }} />
    <div className="page-head"><Breadcrumbs items={[{name:"All rankings directory", path:"/directory"}, {name:"Countries", path}]} />
      <h1>Country rankings directory</h1><p>Find global comparisons and local rankings for countries and territories.</p>
    </div>
    <div className="directory-grid">{[...groups].sort(([a],[b]) => a.localeCompare(b)).map(([region, countries]) => <section key={region} className="directory-group"><h2>{region}</h2>
      <ul>{countries.map(c => <li key={c.code}><Link href={`/country/${c.code}`} prefetch={false}>{c.name ?? c.code}</Link></li>)}</ul>
    </section>)}</div>
  </>;
}
