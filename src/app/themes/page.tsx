import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";
import { publishedThemes, themeRankings } from "@/lib/theme-content";

export const metadata = pageMetadata("Themes: rankings read together", "Curated bundles of country rankings on one subject — AI infrastructure, wealth and the cost of living, aging and work — with what each measure adds.", "/themes");

export default function ThemesPage() {
  const themes = publishedThemes();
  return <>
    <div className="page-head">
      <Breadcrumbs items={[{ name: "Themes", path: "/themes" }]} />
      <h1>Themes: one subject, several rankings</h1>
      <p>A single table answers a narrow question. Each theme puts related rankings side by side, so you can see the same subject from several angles.</p>
    </div>
    <div className="theme-grid">{themes.map((t) => <Link key={t.id} className="theme-card" href={`/themes/${t.id}`}>
      <span className="theme-icon" aria-hidden="true">{t.icon}</span>
      <h2>{t.title}</h2>
      <p>{t.dek}</p>
      <span className="muted">{themeRankings(t).length} rankings →</span>
    </Link>)}</div>
  </>;
}
