import assert from "node:assert/strict";
import test from "node:test";
import { positions } from "../src/lib/history-insights.ts";

test("countries tied for first share rank one and the next country ranks third", () => {
  const values = new Map([["A", 90], ["B", 90], ["C", 70]]);
  assert.deepEqual(
    positions(values, ["C", "B", "A"], "desc", (code) => code),
    new Map([["A", 1], ["B", 1], ["C", 3]]),
  );
});

test("countries tied behind the leader share rank two", () => {
  const values = new Map([["A", 90], ["B", 70], ["C", 70]]);
  assert.deepEqual(
    positions(values, ["B", "A", "C"], "desc", (code) => code),
    new Map([["A", 1], ["B", 2], ["C", 2]]),
  );
});

test("ascending rankings give the lowest tied values first place", () => {
  const values = new Map([["A", 90], ["B", 70], ["C", 70]]);
  assert.deepEqual(
    positions(values, ["A", "C", "B"], "asc", (code) => code),
    new Map([["B", 1], ["C", 1], ["A", 3]]),
  );
});
