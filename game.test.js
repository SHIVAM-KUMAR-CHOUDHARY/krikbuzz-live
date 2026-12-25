import test from "node:test";
import assert from "node:assert/strict";
import { delivery, points, next } from "./game.js";
delete process.env.GEMINI_API_KEY;
const { answer } = await import("./ai.js");
test("extras count without advancing the over", () => {
  let b = delivery(null, "Wd");
  assert.equal(b.overs, "0.0");
  b = delivery(b, "Nb");
  for (let i = 0; i < 6; i++) b = delivery(b, 1);
  assert.deepEqual(
    [b.seq, b.overs, b.total, b.rate, b.overRuns, next(b).over],
    [8, "1.0", 8, "8.00", 8, 2],
  );
});
test("innings and rounds preserve sequence", () => {
  let b;
  for (let i = 0; i < 10; i++) b = delivery(b, "W");
  assert(b.end);
  b = delivery(b, 1);
  assert.equal(b.target, 1);
  assert(b.end);
  b = delivery(b, 4);
  assert.deepEqual([b.seq, b.innings, b.round, b.total], [12, 1, 2, 4]);
});
test("bucket edges", () => {
  assert.deepEqual(
    [5, 6, 10, 11].map((x) => points("0-5", x)),
    [10, 3, 3, 0],
  );
  assert.equal(points("11+", 11), 10);
});
test("grounded answer excludes extras and refuses forecasts", async () => {
  const b = delivery(null, "Wd");
  assert.match(
    await answer("Who is the top scorer?", [b, delivery(b, 4)]),
    /4 runs/,
  );
  assert.match(await answer("Who will win?", [b]), /can't answer/);
});
