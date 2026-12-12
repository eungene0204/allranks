import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FreshnessBadge from "@/components/FreshnessBadge";
import RankBadge from "@/components/RankBadge";
import { studioAllowed } from "@/lib/card";
import ShareBar from "@/components/ShareBar";
import { FrontFeaturedStory } from "@/components/HomeFront";
import { featuredStories } from "@/lib/featured-story";

export const metadata: Metadata = { title: "Design system", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ key?: string }> };
type Token = { name: string; value: string; note: string; group: string };

/** Reads src/app/tokens.css so the catalogue can never drift from the real tokens. */
function readTokens(): Token[] {
  let src = "";
  try { src = readFileSync(join(process.cwd(), "src/app/tokens.css"), "utf8"); } catch { return []; }
  const light = src.slice(0, src.indexOf(':root[data-theme="dark"]'));
  const tokens: Token[] = [];
  let group = "";
  for (const line of light.split("\n")) {
    const heading = line.match(/\/\*\s*──\s*([^─]+?)\s*──/);
    if (heading) group = heading[1].split(":")[0].trim();
    for (const m of line.matchAll(/(--[\w-]+):\s*([^;]+);(?:\s*\/\*\s*([^*]+?)\s*\*\/)?/g))
      tokens.push({ name: m[1], value: m[2].trim(), note: m[3] ?? "", group });
  }
  return tokens;
}

const by = (tokens: Token[], test: (t: Token) => boolean) => tokens.filter(test);

/** Internal reference: every token and primitive, rendered live (theme toggle applies). Development or STUDIO_KEY only. */
export default async function DesignSystemPage({ searchParams }: Props) {
  const { key } = await searchParams;
  if (!studioAllowed(key)) notFound();
  const tokens = readTokens();
  const colors = by(tokens, (t) => t.group === "Colour" && !t.name.startsWith("--chart"));
  const chart = by(tokens, (t) => t.name.startsWith("--chart"));
  const sizes = by(tokens, (t) => t.name.startsWith("--fs-") || t.name === "--type-display" || t.name === "--type-figure");
  const space = by(tokens, (t) => t.name.startsWith("--space-"));
  const radii = by(tokens, (t) => t.name.startsWith("--radius"));
  const shadows = by(tokens, (t) => t.name.startsWith("--shadow"));

  return <>
    <div className="page-head">
      <p className="eyebrow">Internal reference</p>
      <h1>Design system</h1>
      <p>Tokens are read from <code>src/app/tokens.css</code>; rules live in <code>docs/design-system.md</code>. Toggle the theme in the header to check dark mode.</p>
    </div>

    <section className="ds-section">
      <h2 className="section">Colour</h2>
      <div className="ds-swatches">
        {[...colors, ...chart].map((t) => <figure key={t.name} className="ds-swatch">
          <i style={{ background: `var(${t.name})` }} />
          <figcaption><b>{t.name}</b><span className="num">{t.value}</span>{t.note && <span>{t.note}</span>}</figcaption>
        </figure>)}
      </div>
    </section>

    <section className="ds-section">
      <h2 className="section">Type</h2>
      <p className="muted">Sans for data and UI (<code>--font-sans</code>), serif only for editorial headlines and quotes (<code>--font-serif</code>). Weights: 400 · 600 · 700 · 800.</p>
      <div className="ds-rows">
        {sizes.map((t) => <div key={t.name} className="ds-row">
          <code>{t.name}</code><span className="num muted">{t.value}</span>
          <span style={{ fontSize: `var(${t.name})`, lineHeight: 1.2 }}>Every ranking in the world</span>
        </div>)}
        <div className="ds-row"><code>--font-serif</code><span className="muted">editorial</span><span style={{ fontFamily: "var(--font-serif)", fontSize: "var(--fs-2xl)" }}>Europe holds 7 of the top 10</span></div>
      </div>
    </section>

    <section className="ds-section">
      <h2 className="section">Space · radius · elevation</h2>
      <div className="ds-rows">
        {space.map((t) => <div key={t.name} className="ds-row"><code>{t.name}</code><span className="num muted">{t.value}</span><i className="ds-bar" style={{ width: `var(${t.name})` }} /></div>)}
      </div>
      <div className="ds-swatches">
        {radii.map((t) => <figure key={t.name} className="ds-swatch"><i className="ds-radius" style={{ borderRadius: `var(${t.name})` }} /><figcaption><b>{t.name}</b><span className="num">{t.value}</span>{t.note && <span>{t.note}</span>}</figcaption></figure>)}
        {shadows.map((t) => <figure key={t.name} className="ds-swatch"><i className="ds-radius" style={{ boxShadow: `var(${t.name})`, borderRadius: "var(--radius)" }} /><figcaption><b>{t.name}</b>{t.note && <span>{t.note}</span>}</figcaption></figure>)}
      </div>
    </section>

    <section className="ds-section">
      <h2 className="section">Primitives</h2>
      <div className="ds-demo">
        <button className="btn btn-primary">Primary</button>
        <button className="btn">Secondary</button>
        <button className="btn btn-ghost">Ghost</button>
        <button className="btn btn-sm">Small</button>
        <button className="btn" disabled>Disabled</button>
      </div>
      <div className="ds-demo">
        <button className="tab on">Tab on</button><button className="tab">Tab</button>
        <span className="chip">Chip</span><span className="chip chip-warn">Warning chip</span>
        <span className="tag">Tag · Economy</span>
        <FreshnessBadge year={new Date().getFullYear()} /><FreshnessBadge year={2019} />
      </div>
      <div className="ds-demo"><RankBadge rank={1} /><RankBadge rank={2} /><RankBadge rank={3} /><RankBadge rank={4} /><RankBadge rank={27} /></div>
      <div className="ds-grid">
        <div className="card"><span className="tag">Card · .card</span><h3>Container for a ranking or story</h3><p className="muted" style={{ margin: 0 }}>Surface, line border, <code>--radius</code>, <code>--shadow</code>; border turns accent on hover.</p></div>
        <div className="keystat"><span className="ks-label">Keystat · .keystat</span><b className="num">$147,252</b><span className="ks-rank">#1 of 190</span></div>
        <div className="panel"><p className="eyebrow">Eyebrow · .eyebrow</p><p style={{ margin: 0 }}>Panel · <code>.panel</code> for grouped content without hover.</p></div>
      </div>
    </section>

    <section className="ds-section" id="ds-stories">
      <h2 className="section">Data stories</h2>
      <p className="muted">Share bar (<code>ShareBar</code>): labels inside when they fit, above the bar when not — extreme shares and long names.</p>
      <div className="featured-story ds-share-bars">
        {[0.01, 0.03, 0.05, 0.43, 0.9, 0.99].map((x) => <ShareBar key={x} lead={x === 0.43 ? "🇺🇸 United States" : "🇨🇫 Central African Republic"} share={x} />)}
      </div>
      <p className="muted">Every theme’s featured story (<code>src/lib/featured-story.ts</code>); the home page shows one a day.</p>
      {featuredStories().map((s) => <FrontFeaturedStory key={s.theme.id} story={s} />)}
    </section>
  </>;
}
