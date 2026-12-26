import test from "node:test";
import assert from "node:assert/strict";
import { completedMatches } from "./results.js";
function round(round, total, wickets = 2) {
  return [
    { round, team: "Kolkata", innings: 1, total: 50, end: true },
    { round, team: "Mumbai", innings: 2, total, wickets, end: true },
  ];
}
test("history keeps ten newest completed rounds and skips live innings", () => {
  const rows = Array.from({ length: 12 }, (_, i) => round(i + 1, 51)).flat();
  rows.push(...round(13, 12));
  rows.at(-1).end = false;
  const matches = completedMatches(rows);
  assert.deepEqual(
    matches.map((x) => x.round),
    [12, 11, 10, 9, 8, 7, 6, 5, 4, 3],
  );
  assert.deepEqual(completedMatches([]), []);
});
test("winning margins follow cricket rules, including ties", () => {
  assert.equal(
    completedMatches(round(5, 49))[0].result,
    "Kolkata won by 1 run",
  );
  assert.equal(
    completedMatches(round(5, 55, 9))[0].result,
    "Mumbai won by 1 wicket",
  );
  assert.equal(completedMatches(round(5, 50))[0].winner, null);
  assert.equal(
    completedMatches(round(5, 54, 0))[0].result,
    "Mumbai won by 10 wickets",
  );
});
