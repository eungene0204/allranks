import "server-only";
import { allRankings, countryInfo, getRanking } from "./data";
import { PER_PERSON, rankingExplainer, type ExplainerSection } from "./explainer";
import { explainerNotes, type ExplainerNote } from "./explainer-notes";
import { isCountryList, rankingEntity } from "./entity";
import { allowsMultiple, profileRanking } from "./insight-engine";
import { perPersonStory } from "./per-person-story";
import { planStory, type Beat, type BeatRole } from "./story-plan";
import { pickViz } from "./viz";
import { rankingGlance } from "./glance";
import { narrativeEdges, nextQuestions, type NarrativeEdge } from "./narrative-graph";
import { rankingDivergences, type Divergence } from "./rank-pairs";
import { rankingDiscoveries, rankingInsightList, rankingStory } from "./story";
import { headlineSays, keyTakeawayPoints } from "./takeaways";
import { rankingTiers, type TierProfile } from "./tiers";
import type { Ranking } from "./types";

// The ranking page as one argument: main finding → the rest from most to least striking → next questions, in an order and length that follow the
// data (src/lib/story-plan.ts). This module turns every analysis that has something to say into a scored beat, plans the story,
// and writes the bridge before a chart section from the same
// computed facts the sections print (src/lib/glance.ts, insight-engine.ts, tiers.ts, rank-pairs.ts). A bridge says why the
// next section follows; it never adds a cause or a number the sections do not show. A stage with no data gets no bridge.

/** One analysis on the page: a computed or reviewed explainer section, or one of the chart sections (top vs bottom, another
 * measure, what stands out, regional context). `takeaway` is the sentence Key Takeaways may use for it. */
export type StoryBeat = Beat & { section?: ExplainerSection; takeaway?: string };

export type NarrativeArc = {
  bridges: { context?: string; discovery?: string; contrast?: string; revelation?: string; explore?: string };
  /** "Key Takeaways": up to three findings in story order. */
  takeaways: string[];
  /** The story after Key Takeaways (src/lib/story-plan.ts): the main finding, then the rest (the twist included) from most to
   *  least striking, with reviewed notes placed in. */
  story: StoryBeat[];
  /** The story beat that cuts against the obvious reading: it is in `story`, and gets its own label. */
  twist?: StoryBeat;
  /** Analyses too weak for the story, strongest first: shown folded. */
  more: StoryBeat[];
  /** "What this measure shows — and what it doesn't": a definition, shown with the methodology. */
  reading?: ExplainerSection;
  /** Reviewed notes on how the measure is defined and collected: shown with the methodology, not between findings. */
  background: ExplainerSection[];
  /** Sentences already on the page in Key Takeaways, for sections that must not repeat them. */
  shown: string[];
  next: NarrativeEdge[];
};

function revelationBridge(d: Divergence): string | undefined {
  const [x] = d.biggest;
  if (!x || x.here === x.there) return undefined;
  return `On ${d.other.title}, ${x.name} is #${x.there}, not #${x.here}. ${d.question}: the same ${d.count} countries, in a different order.`;
}

/** Bridges are built from the numbers the next section prints, so no two pages read the same sentence. */
function contrastBridge(t: TierProfile, afterDiscovery: boolean, noun: string): string {
  return afterDiscovery
    ? `At the other end, the median of the last ${t.size} ${noun} is ${t.bottom.formatted}, against ${t.top.formatted} for the first ${t.size}.`
    : `The first ${t.size} ${noun} have a median of ${t.top.formatted}; the last ${t.size}, ${t.bottom.formatted}.`;
}

const nameList = (xs: string[]) => (xs.length <= 2 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function reversal(d: Divergence | undefined): string {
  const x = d?.biggest[0];
  if (!d || !x || x.here === x.there) return "";
  return `The order changes on another measure (${d.other.title}): ${x.name} is #${x.here} here and #${x.there} there`;
}

const GEOGRAPHY = /\b(Holds|Has|Dominates)\b.*\b(Top|First) \d+$|Spread Across Regions/;
const OTHER_MEASURE = "Does Another Measure Agree?";

/** The regional box plot under "In context": world country lists of numbers, unless the hero chart already shows regions. */
export function supportsStoryContext(r: Ranking): boolean {
  const p = profileRanking(r);
  const numeric = (p.kind === "quantity" || p.kind === "level") && p.n >= 5 && p.distinct > 2;
  return numeric && isCountryList(r) && p.n >= 30 && !["strip", "regions", "dots"].includes(pickViz(r) ?? "");
}

/** Strength of the top-vs-bottom contrast: how many times apart the two medians are, when a multiple reads sensibly. */
function tierScore(r: Ranking, t: TierProfile): number {
  const hi = Math.max(t.top.median, t.bottom.median), lo = Math.min(t.top.median, t.bottom.median);
  const ratio = lo > 0 ? hi / lo : 0;
  // Some gap between the two ends is in every table, and a huge one is expected for totals (big countries against small), so
  // this beat rarely leads: it earns a place by an exceptional multiple or a clear regional split.
  const base = allowsMultiple(r) && ratio >= 1.5 ? 0.2 + Math.log10(ratio) / 4 : 0.35;
  return Math.min(0.7, base + (t.geography ? 0.05 : 0));
}

export function rankingNarrative(r: Ranking): NarrativeArc {
  const e = rankingEntity(r);
  const glance = rankingGlance(r);
  const story = rankingStory(r);
  const found = rankingDiscoveries(r);
  const tiers = rankingTiers(r);
  const divergences = rankingDivergences(r, getRanking);
  const bridges: NarrativeArc["bridges"] = {};
  if (glance) bridges.context = glance.gapTitle === "Top share"
    ? `${glance.leader.name} alone accounts for ${glance.gap}, while the median ${e.one} records ${glance.median}. Region by region, the rest:`
    : `${glance.leader.name} is first at ${glance.leader.value}, ${glance.gap} of ${glance.median} across the ${glance.n} ${glance.noun}. Region by region, the rest:`;
  const reveal = divergences.map(revelationBridge).find(Boolean);
  if (reveal) bridges.revelation = reveal;
  const rows = profileRanking(r).entries;
  const last = rows[rows.length - 1];
  bridges.explore = rows.length > 1
    ? `From ${rows[0].name} at #${rows[0].rank} to ${last.name} at #${last.rank}${rows.filter((x) => x.rank === last.rank).length > 1 ? " (tied)" : ""}: find any of the ${rows.length} ${e.many}, compare two side by side, or read the full table.`
    : `Find the ${e.one}, or read the full table.`;

  // Computed sections, minus those a reviewed note replaces; the slope chart below tells the other-measure comparison.
  const notes = explainerNotes(r.id);
  const replaced = new Set(notes.flatMap((n) => n.replaces ?? []));
  const showDivergence = divergences.length > 0;
  // Told above as the page's main story (FR-183): not folded below a second time.
  const perPerson = perPersonStory(r, getRanking("population"), (code) => countryInfo(code)?.name);
  const sections = rankingExplainer(r, countryInfo, { tiers, divergences, lookup: getRanking })
    .filter((s) => !replaced.has(s.heading) && !(perPerson && s.heading === PER_PERSON) && !(showDivergence && s.heading === OTHER_MEASURE));
  const reading = sections.find((s) => s.role === "definition");
  // The explainer's region sentence would restate a regional finding the engine already made.
  const regional = [rankingInsightList(r)[0], ...found].some((i) => i && (i.kind === "regional-cluster" || i.kind === "country-concentration"));
  const sectionTakeaway = (s: ExplainerSection) => (s.takeaway && !(regional && / of the top 10 are in /.test(s.takeaway)) ? s.takeaway : undefined);

  // Every analysis that has something to say, as a beat with a role and a strength.
  const beats: StoryBeat[] = sections.filter((s) => s.role === "evidence" || s.role === "twist")
    .map((s) => ({ key: `section:${s.heading}`, role: s.role as BeatRole, score: s.score ?? 0, section: s, takeaway: sectionTakeaway(s) }));
  if (tiers) beats.push({ key: "tiers", role: "evidence", score: tierScore(r, tiers), descriptive: true, takeaway: tiers.gap });
  if (showDivergence) {
    const x = divergences[0].biggest.find((y) => y.here !== y.there);
    beats.push({ key: "divergence", role: "twist", score: x ? Math.min(1, 0.45 + Math.abs(x.here - x.there) / 40) : 0.3, takeaway: reversal(divergences[0]) || undefined });
  }
  if (found.length) beats.push({ key: "discoveries", role: "evidence", score: Math.min(1, found[0].score * 0.8), takeaway: found[0].text });
  if (supportsStoryContext(r)) beats.push({ key: "context", role: "evidence", score: 0.35 });

  let plan = planStory(beats);
  // Key Takeaways follow the story: the main finding, the twist, then the evidence and the remaining findings. The headline
  // is the H1 right above the chart, so a takeaway restating it (same numbers and names, any wording) is skipped.
  const headlineText = story.text !== r.title ? story.text : "";
  const told = plan.scenes.map((b) => b.takeaway ?? "");
  const parts = [perPerson?.takeaway ?? "", ...told, found[0]?.text ?? "", reversal(divergences[0]), found[1]?.text ?? ""];
  const extra = sections.map(sectionTakeaway).map((t) => t ?? "");
  // The two ends' medians fill a slot only when nothing more particular to this list does.
  const takeaways = keyTakeawayPoints([...parts, ...extra, tiers?.gap ?? ""], [headlineText]);
  // "What stands out" lists only the findings neither the headline nor Key Takeaways already state; with none left it is not a beat.
  const rest = found.filter((i) => !takeaways.some((t) => t.startsWith(i.text)) && !(headlineText && (headlineText.startsWith(i.text) || headlineSays(headlineText, i.text))));
  // It is as strong as the best finding it still has to tell, not as the one Key Takeaways took from it.
  const discoveries = beats.find((b) => b.key === "discoveries");
  if (discoveries) {
    if (rest.length) discoveries.score = Math.min(1, rest[0].score * 0.8);
    plan = planStory(rest.length ? beats : beats.filter((b) => b !== discoveries));
  }
  const named = [...new Set(rest.flatMap((i) => i.focus))].slice(0, 3);
  if (rest.length) bridges.discovery = `${rest.length === 1 ? "One more finding" : `${rest.length} more findings`} in the ${r.items.length} ${e.many}${named.length ? `, about ${nameList(named)}` : ""}:`;

  // Reviewed notes go where their position says, relative to the story: first after the main finding, after the regional
  // section wherever it landed, or at the end of the evidence.
  const main = [...plan.scenes];
  const more = [...plan.more];
  const asBeat = (n: ExplainerNote): StoryBeat => {
    const { position: _p, replaces: _r, ...section } = n;
    return { key: `note:${n.heading}`, role: "evidence", score: 1, section };
  };
  const firstAt = main.length ? 1 : 0;
  const background: ExplainerSection[] = [];
  let inserted = 0;
  for (const n of notes) {
    const beat = asBeat(n);
    // A definition never interrupts the findings; on a list with no finding to tell, it is the story.
    if (n.position === "methodology" && plan.scenes.length) { background.push(beat.section!); continue; }
    if (n.position === "before-reading") { main.push(beat); continue; }
    if (n.position === "after-geography") {
      const inMain = main.findIndex((b) => b.section && GEOGRAPHY.test(b.section.heading));
      const inMore = more.findIndex((b) => b.section && GEOGRAPHY.test(b.section.heading));
      if (inMain >= 0) { main.splice(inMain + 1, 0, beat); continue; }
      if (inMore >= 0) { more.splice(inMore + 1, 0, beat); continue; }
    }
    main.splice(firstAt + inserted++, 0, beat);
  }
  // The contrast bridge reads "now the other end" only when the discoveries came before it.
  const order = main.map((b) => b.key);
  if (tiers) bridges.contrast = contrastBridge(tiers, order.includes("discoveries") && order.indexOf("discoveries") < order.indexOf("tiers"), e.many);

  const next = nextQuestions(narrativeEdges(r, allRankings()));
  return { bridges, takeaways, shown: takeaways, story: main, twist: plan.twist, more, reading, background, next };
}
