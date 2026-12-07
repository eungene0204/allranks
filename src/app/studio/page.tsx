import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Studio from "@/components/Studio";
import { studioAllowed } from "@/lib/card";
import { getRanking } from "@/lib/data";
import { canonicalUrl } from "@/lib/seo";
import { rankingHeadline, storyPeriod } from "@/lib/story";
import { pickViz } from "@/lib/viz";

export const metadata: Metadata = { title: "Graphic studio", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ id?: string; key?: string }> };

/** Internal template editor: pick a ranking, adjust the words, export every share size. Development or STUDIO_KEY only. */
export default async function StudioPage({ searchParams }: Props) {
  const { id, key } = await searchParams;
  if (!studioAllowed(key)) notFound();
  const r = id ? getRanking(id) : undefined;
  return <>
    <div className="page-head">
      <h1>Graphic studio</h1>
      <p>Pick a ranking, choose a template, edit the headline and export every share size. Numbers always come from the verified ranking.</p>
    </div>
    <Studio key={r?.id ?? "none"} studioKey={key ?? ""} ranking={r && {
      id: r.id,
      title: r.title,
      unit: r.unit,
      entries: r.items.length,
      headline: rankingHeadline(r),
      subtitle: `${r.title} · ${r.unit}`,
      source: r.source.name,
      period: storyPeriod(r),
      url: canonicalUrl(`/ranking/${r.id}`),
      template: pickViz(r) === "podium" ? "leader" : "bars",
      verified: !(r.source.verified === false),
    }} />
  </>;
}
