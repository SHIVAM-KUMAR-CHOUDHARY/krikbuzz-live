import test from "node:test";
import assert from "node:assert/strict";
import { delivery } from "./game.js";

// This test file runs in its own Node test process. Never send a real request.
process.env.GEMINI_API_KEY = "test-only";
const { answer, commentary, moderate } = await import("./ai.js");
const first = delivery(null, "Wd");
const rows = [first, delivery(first, 4)];
const refusal = "I can't answer that from the stored deliveries.";

test("common score questions use stored data without calling Gemini", async t => {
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
    reply(content));
  assert.equal(await answer("How are they doing?", rows), "Kolkata 5/0 after 0.1 overs.");
  content = "Kolkata 999/0";
  assert.equal(await answer("How are they doing?", rows), refusal);
});

function reply(text) {
  return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] });
}

test("Gemini moderation uses a header and rejects unknown decisions", async t => {
  let result = "ALLOW";
  const request = t.mock.method(globalThis, "fetch", async () => reply(result));
  assert.equal(await moderate("Great shot!"), "ALLOW");
  const [url, init] = request.mock.calls[0].arguments;
  assert.ok(!url.includes("test-only"));
  assert.equal(init.headers["x-goog-api-key"], "test-only");
  assert.deepEqual(JSON.parse(init.body).generationConfig.responseSchema.enum, ["ALLOW", "BLOCK"]);
  result = "BLOCK";
  assert.equal(await moderate("Sample message"), "BLOCK");
  result = "maybe";
  assert.equal(await moderate("Another message"), null);
});

test("commentary reuses the phrase with the latest score", async t => {
  const request = t.mock.method(globalThis, "fetch", async () => reply("Four runs"));
  assert.equal(await commentary(rows[1]), "Four runs · Kolkata 5/0");
  assert.equal(await commentary(delivery(rows[1], 4)), "Four runs · Kolkata 9/0");
  assert.equal(request.mock.callCount(), 1);
});

test("a blocked response gives no chat permission", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ candidates: [] }));
  assert.equal(await moderate("Sample message"), null);
});

test("quota errors pause requests and leave direct answers working", async t => {
  const isolated = await import("./ai.js?quota");
  const request = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  assert.equal(await isolated.answer("Who will win?", rows), refusal);
  assert.equal(await isolated.moderate("Hello"), null);
  assert.equal(await isolated.answer("Score?", rows), "Kolkata 5/0 after 0.1 overs.");
  assert.equal(request.mock.callCount(), 1);
});
