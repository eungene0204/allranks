import { historySection } from "@/lib/history-insights";
import { rankingHistoryStory } from "@/lib/ranking-history";
import type { Ranking } from "@/lib/types";
import HistoryScrolly from "./HistoryScrolly";
import Bump from "./viz/Bump";
import { FigureMark } from "@/components/FigureMark";

/**
 * Change over time as part of the story (requirement 11). Rendered in two Suspense slots on the ranking page: "lead" (right
 * after the hook, before the snapshot chart) when the best change finding outscores the snapshot headline, otherwise
 * "discovery". Exactly one of the two renders; both share one fetch (React cache).
 */
export default async function RankingHistoryStory({ ranking: r, slot, headlineScore }: { ranking: Ranking; slot: "lead" | "discovery"; headlineScore: number }) {
  const story = await rankingHistoryStory(r);
  const section = story && historySection(story, headlineScore);
  if (!story || !section) return null;
  if ((slot === "lead") !== section.lead) return null;
  // The <h2> states the finding and the chart colours exactly the lines that finding names (historySection, one function).
  const { title, focus, tone, steps } = section;
  const chart = <Bump years={story.years} lines={story.lines} count={story.count} focus={focus} tone={tone} labelled={steps.flatMap((i) => i.focus)} title={r.title} />;
  return <section className={`history-story history-story-${slot}`} aria-labelledby={`history-story-${slot}`}>
    <p className="story-eyebrow">{story.from}–{story.to} · how it changed</p>
    <h2 id={`history-story-${slot}`}>{title}</h2>
    {/* Scrollytelling only further down the page: in the lead slot it would push the snapshot chart several screens away. */}
    {slot === "discovery" && steps.length >= 2
      ? <HistoryScrolly steps={steps.map((i, k) => ({ text: k === 0 && i.text === title ? "" : i.text, focus: i.focus, tone: i.tone, figure: i.figure }))}>{chart}</HistoryScrolly>
      : <figure className="history-figure">{chart}
        {steps.length > 1 && <figcaption>{steps.slice(1).map((i) => <span key={i.kind} className="history-point">{i.figure && <FigureMark className="story-figure" figure={i.figure} />}{i.text}.</span>)}</figcaption>}
      </figure>}
    <p className="comparison-note">Positions are recounted each year among the {story.count} countries in this table with a value in both {story.from} and {story.to}, so they can differ from the full table, and the rank axis is logarithmic; years in which any of them lacks a value are skipped. Rank changes and value changes are reported separately. Source: the publisher’s annual series.</p>
  </section>;
}
