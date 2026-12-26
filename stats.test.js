import test from "node:test";
import assert from "node:assert/strict";
import { card, chase, player } from "./stats.js";
import { delivery } from "./game.js";

test("scorecard reconciles runs, wickets, extras and over boundaries", () => {
  const rows = [];
  for (const n of ["Wd", "Nb", 4, 6, 0, 0, 2, "W", 3])
    rows.push(delivery(rows.at(-1), n));
  const { bats, overs, extras } = card(rows);
  assert.equal(extras, 2);
  assert.equal(
    bats.reduce((s, b) => s + b.runs, extras),
    rows.at(-1).total,
  );
  assert.deepEqual(
    overs.map((x) => [x.balls, x.runs, x.wickets]),
    [
      [6, 14, 1],
      [1, 3, 0],
    ],
  );
  assert.equal(bats[0].out, true);
  assert.equal(player("Kolkata #1"), "Arjun Sen");
  assert.equal(player("Mumbai #11"), "Om Kulkarni");
});
test("chase estimate counts extras, wickets and finished matches", () => {
  assert.equal(chase(0, 0, 1), 1);
  assert.equal(chase(1, 0, 2), 0);
  assert.equal(chase(1, 3, 0), 0);
  assert.equal(chase(1, 1, 1), 11 / 15);
  assert.ok(chase(20, 12, 3) > chase(30, 12, 3));
});
