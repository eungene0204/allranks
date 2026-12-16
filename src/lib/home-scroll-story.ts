import editions from "../../data/home-scroll-stories.json" with { type: "json" };
import { rankingScrollStory } from "./scroll-story";
import type { Ranking } from "./types";

const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

export function homeScrollStory(rankings: Ranking[], name: (code: string) => string | undefined, day: string) {
  const today = Date.parse(day);
  const edition = editions.findLast(({ start }) => {
    const age = today - Date.parse(start);
    return age >= 0 && age < THREE_DAYS;
  });
  const ranking = edition && rankings.find((r) => r.id === edition.rankingId);
  if (!ranking) return undefined;

  const story = rankingScrollStory(ranking, [], name, rankings);
  return story ? { id: ranking.id, story } : undefined;
}
