import test from "node:test";
import assert from "node:assert/strict";
import { clubs, fixture, teamsFor, upcoming } from "./fixtures.js";
import { delivery } from "./game.js";
import { card, player } from "./stats.js";
import { completedMatches } from "./results.js";

test("all 45 matchups occur once, then reverse batting order", () => {
  const pairs = new Set();
  for (let i = 1; i <= 45; i++) {
    const [a, b] = fixture(i);
    assert.notEqual(a, b);
    pairs.add([a, b].sort().join("/"));
    assert.deepEqual(fixture(i + 45), [b, a]);
    assert.deepEqual(fixture(i + 90), [a, b]);
  }
  assert.equal(pairs.size, 45);
  for (const team of Object.keys(clubs))
    for (let i = 1; i <= 11; i++)
      assert.ok(!player(team + " #" + i).includes("#"));
});
test("ten upcoming fixtures match the next ten simulated rounds", () => {
  let b;
  const rows = [];
  for (const item of upcoming(0)) {
    for (let k = 0; k < 10; k++) {
      b = delivery(b, "W");
      rows.push(b);
      assert.equal(b.round, item.round);
      assert.equal(b.team, item.teams[0]);
    }
    b = delivery(JSON.parse(JSON.stringify(b)), "Wd");
    rows.push(b);
    assert.equal(b.team, item.teams[1]);
    assert.ok(b.end);
    assert.equal(card([b]).overs[0].name, player(item.teams[0] + " #7"));
  }
  assert.equal(new Set(rows.map((x) => x.team)).size, 10);
  const history = completedMatches(rows);
  assert.equal(history.length, 10);
  assert.equal(history[0].winner, fixture(10)[1]);
  assert.deepEqual(
    upcoming(10).map((x) => x.round),
    [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
  );
});
test("legacy match finishes unchanged and next round uses fixtures", () => {
  const legacy = { ...delivery(null, 0), round: 133, end: true, balls: 30 };
  delete legacy.teams;
  const b = delivery(legacy, 1);
  assert.deepEqual(teamsFor(b), ["Kolkata", "Mumbai"]);
  assert.equal(b.team, "Mumbai");
  const c = delivery(b, 2);
  assert.deepEqual(c.teams, upcoming(133)[0].teams);
  assert.equal(c.team, c.teams[0]);
});
