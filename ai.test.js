import test from "node:test";
import assert from "node:assert/strict";
import { delivery } from "./game.js";

// This test file runs in its own Node test process. Never send a real request.
process.env.GROQ_API_KEY = "test-only";
const { answer } = await import("./ai.js");
const first = delivery(null, "Wd");
const rows = [first, delivery(first, 4)];
const refusal = "I can't answer that from the stored deliveries.";

test("common score questions use stored data without calling Groq", async t => {
  const request = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected network request");
  });
  assert.equal(await answer("  CURRENT  score? ", rows), "Kolkata 5/0 after 0.1 overs.");
  assert.equal(await answer("What is the run rate?", rows), "Current run rate is 30.00.");
  assert.equal(await answer("How many wickets have fallen?", rows), "Kolkata have lost 0 wickets.");
  assert.equal(await answer("Top scorer", rows), "Kolkata #1 on 4 runs.");
  assert.equal(await answer("What is the target?", rows), refusal);
  assert.equal(request.mock.callCount(), 0);
});

test("the model may select a fact but cannot supply a made-up score", async t => {
  let content = "score";
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [{ message: { content } }] }));
  assert.equal(await answer("How are they doing?", rows), "Kolkata 5/0 after 0.1 overs.");
  content = "Kolkata 999/0";
  assert.equal(await answer("How are they doing?", rows), refusal);
});

test("an unavailable provider leaves direct answers working", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  assert.equal(await answer("Who will win?", rows), refusal);
  assert.equal(await answer("Score?", rows), "Kolkata 5/0 after 0.1 overs.");
});
