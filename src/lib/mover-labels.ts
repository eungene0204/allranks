import type { Ranking } from "./types";
import type { Direction } from "./semantics.ts";

// Wording for "Who moved up and down" (src/components/RankingMovers.tsx). Pure, so scripts can check it.

/**
 * Column titles and the key line. "Moving up" means moving toward #1, which is a higher value in a descending table and a
 * lower one in an ascending table; whether that is good depends on the measure. Without a known direction the words stay
 * neutral (up/down the list) and the key says what #1 is; with one, the titles say improved or worsened.
 */
export function moverLabels({ order, direction = "neutral" }: { order?: Ranking["order"]; direction?: Direction }) {
  // "value", not the measure's name: names like "firms tracking their CO₂ emissions" do not read as a quantity in this frame.
  const [top, up] = order === "asc" ? ["lowest", "lower"] : ["highest", "higher"];
  const key = `#1 has the ${top} value. Moving up the list means a ${up} value relative to the other countries, not necessarily a change in the country’s own value.`;
  if (direction === "neutral") return { up: "Moved up the list most", down: "Moved down the list most", key, upGood: undefined };
  // Good to be near #1 when higher-is-better in a descending table, or higher-is-worse in an ascending one.
  const upGood = (direction === "higher-is-better") === (order !== "asc");
  return upGood
    ? { up: "Improved most (moved up the list)", down: "Worsened most (moved down the list)", key, upGood }
    : { up: "Worsened most (moved up the list)", down: "Improved most (moved down the list)", key, upGood };
}

