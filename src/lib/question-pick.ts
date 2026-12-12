import type { QuestionOption } from "./question-graph";

// Which of a state's open questions the reader is offered (shared by the server's first render, the browser and the check
// script; no data here).

type State = QuestionOption["next"];
export const stateKey = (s: State) => `${s.table}:${s.country}`;

/**
 * Up to three questions this trail has not asked or already answered. `told`: states (`stateKey`) the page
 * has already answered: its own #1, and whatever its scroll story showed. The opening step offers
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
  const edges = of("edge"), derived = of("derived"), compare = of("compare"), leader = of("leader");
  const turn = trail.some((q) => q.kind === "compare") ? [...leader, ...compare] : [...compare, ...leader];
  // The page has already told both halves of a combined question: it is the natural next one, so the opening step has it.
  const ready = derived.filter((q) => q.sources.every((x) => told.some((t) => t.startsWith(`${x.id}:`)))).slice(0, 1);
  const order = trail.length === 0
    ? [...edges.slice(0, limit - ready.length), ...ready, ...edges.slice(limit - ready.length), ...derived.filter((q) => !ready.includes(q)), ...turn]
    : [...edges.slice(0, 1), ...turn.slice(0, 1), ...derived.slice(0, 1), ...edges.slice(1), ...turn.slice(1), ...derived.slice(1)];
  return order.slice(0, limit);
}
