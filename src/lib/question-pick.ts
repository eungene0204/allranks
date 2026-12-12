import type { QuestionOption } from "./question-graph";

// Which of a state's open questions the reader is offered (shared by the server's first render, the browser and the check
// script; no data here).

type State = QuestionOption["next"];
export const stateKey = (s: State) => `${s.table}:${s.country}`;

/** An answer that already places this country on the same list ("Singapore is #1; Luxembourg is #2") answers the edge too. */
const answers = (by: QuestionOption[], q: QuestionOption) => by.some((x) => x.next.table === q.next.table && x.marks.some((m) => m.code === q.next.country));

/**
 * Up to three questions this trail has not asked or already answered. `told`: states (`stateKey`) the page
 * has already answered: its own #1, and whatever its scroll story showed. The opening step starts with
 * the question that answer raises (the topic's hand-written lead, else two rankings combined), then
 * related subjects about the same country; later ones mix one related subject, one turn to another country (the reader's
 * first, then this list's leader) and the question that combines two rankings once one of them has come up.
 */
export function pickQuestions(options: QuestionOption[], trail: QuestionOption[], told: string[], limit = 3): QuestionOption[] {
  const asked = new Set([...told, ...trail.flatMap((q) => [q.key, stateKey(q.next)])]);
  const last = trail.at(-1);
  // The last answer may already have placed the other country on this same list.
  const placed = (q: QuestionOption) => q.kind === "compare" && last?.next.table === q.next.table && last.marks.some((m) => m.code === q.next.country);
  const open = options.filter((q) => !asked.has(q.key) && !asked.has(stateKey(q.next)) && !placed(q));
  const of = (kind: QuestionOption["kind"]) => open.filter((q) => q.kind === kind);
  const edges = of("edge").filter((q) => !answers(trail, q)), derived = [...of("lead"), ...of("derived")], compare = of("compare"), leader = of("leader");
  const turn = trail.some((q) => q.kind === "compare") ? [...leader, ...compare] : [...compare, ...leader];
  const first = derived.slice(0, 1);
  const order = trail.length === 0
    ? [...first, ...edges.filter((q) => !answers(first, q)), ...derived.slice(1), ...turn]
    : [...edges.slice(0, 1), ...turn.slice(0, 1), ...derived.slice(0, 1), ...edges.slice(1), ...turn.slice(1), ...derived.slice(1)];
  return order.slice(0, limit);
}
