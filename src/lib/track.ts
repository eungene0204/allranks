// Engagement events (story_step_view, next_question_click, guess_submit, …) sent through the site's Google Analytics tag.
// Nothing is sent when GA is not loaded (no measurement ID, blocked, or not consented): this layer never loads a tag itself and
// never adds personal data — only what the page shows (story id, step, chart type) and the viewport class.
// `content_version` names the storytelling layout, so the old and new versions can be compared on the same events.

export const CONTENT_VERSION = "v2";

export type TrackEvent =
  | "story_start" | "story_step_view" | "story_complete" | "story_exit"
  | "chart_interaction" | "chart_view_change" | "country_pin" | "country_compare"
  | "guess_start" | "guess_submit" | "guess_skip"
  | "next_question_view" | "next_question_click" | "second_story_start" | "question_trail_step"
  | "full_ranking_view" | "source_expand" | "source_click" | "share_click" | "infographic_download";

const viewport = () => (window.innerWidth < 640 ? "mobile" : window.innerWidth < 1024 ? "tablet" : "desktop");

export function track(name: TrackEvent, params: Record<string, string | number | boolean | undefined> = {}) {
  if (typeof window === "undefined" || !window.gtag) return;
  window.gtag("event", name, { viewport_type: viewport(), content_version: CONTENT_VERSION, ...params });
}
