import test from "node:test";
import assert from "node:assert/strict";
import { buckets, delivery, predictionTarget, points } from "./game.js";

for (const extra of ["Wd", "Nb"]) {
  test(extra + " opens the next over and locks its predictions", () => {
    let b;
    for (let i = 0; i < 6; i++) b = delivery(b, 1);
    assert.equal(predictionTarget(b).over, 2);
    const first = delivery(b, extra);
    assert.equal(first.overs, "1.0");
    assert.equal(first.overRuns, 1);
    assert.equal(predictionTarget(first).over, 3);
  });
}

test("a chase ending mid-over moves predictions to the next round", () => {
  let b = delivery(null, 4);
  for (let i = 1; i < 120; i++) b = delivery(b, 0);
  for (const runs of [1, 2, 2]) b = delivery(b, runs);
  assert.equal(b.target, 5);
  assert.equal(b.overs, "0.3");
  assert(b.end && !b.complete);
  assert.deepEqual(predictionTarget(b), { round: 2, innings: 1, over: 1 });
});

test("exact, adjacent and distant predictions score 10, 3 and 0", () => {
  const scores = runs => buckets.map(bucket => points(bucket, runs));
  assert.deepEqual(scores(5), [10, 3, 0]);
  assert.deepEqual(scores(6), [3, 10, 3]);
  assert.deepEqual(scores(10), [3, 10, 3]);
  assert.deepEqual(scores(11), [0, 3, 10]);
});
