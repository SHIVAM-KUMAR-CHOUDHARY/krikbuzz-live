import test from "node:test";
import assert from "node:assert/strict";
import { delivery } from "./game.js";

// This test file runs in its own Node test process. Never send a real request.
process.env.GEMINI_API_KEY = "test-only";
process.env.GEMINI_COMMENTARY_LIMIT = "9";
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
  t.mock.method(console, "warn", () => {});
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
  t.mock.method(console, "warn", () => {});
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

test("commentary rotates phrases with the latest score", async t => {
  const request = t.mock.method(globalThis, "fetch", async () => reply("Four runs"));
  assert.equal(await commentary(rows[1]), "Four runs · Kolkata 5/0");
  assert.equal(await commentary(delivery(rows[1], 4)), "Four added · Kolkata 9/0");
  assert.equal(request.mock.callCount(), 1);
});

test("a blocked response gives no chat permission", async t => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => Response.json({ candidates: [] }));
  assert.equal(await moderate("Sample message"), null);
});

test("quota errors pause requests and leave direct answers working", async t => {
  t.mock.method(console, "warn", () => {});
  const isolated = await import("./ai.js?quota");
  const request = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  assert.equal(await isolated.answer("How is the batting going?", rows), refusal);
  assert.equal(await isolated.moderate("Hello"), null);
  assert.equal(await isolated.answer("Score?", rows), "Kolkata 5/0 after 0.1 overs.");
  assert.equal(request.mock.callCount(), 1);
});

test("simultaneous fours share a Gemini call and keep separate scores", async t => {
  const ai = await import("./ai.js?pending");
  const request = t.mock.method(globalThis, "fetch", async () => reply("Four added"));
  const a = delivery(null, 4), b = delivery(a, 4);
  assert.deepEqual(await Promise.all([a, b, delivery(b, 4)].map(ai.commentary)), [
    "Four added · Kolkata 4/0",
    "Four more on the board · Kolkata 8/0",
    "Four runs · Kolkata 12/0",
  ]);
  assert.equal(request.mock.callCount(), 1);
});

test("commentary timeout falls back, protects logs and retries after a minute", async t => {
  const ai = await import("./ai.js?timeout");
  let now = 1000;
  t.mock.method(Date, "now", () => now);
  const warn = t.mock.method(console, "warn", () => {});
  const request = t.mock.method(globalThis, "fetch", async () => {
    if (now === 1000) throw new DOMException("private data", "TimeoutError");
    return reply("A maximum");
  });
  const b = delivery(null, 6);
  assert.equal(await ai.commentary(b), "Match update: Six runs · Kolkata 6/0");
  assert.match(await ai.commentary(delivery(b, 0)), /^Match update: Dot ball/);
  assert.equal(request.mock.callCount(), 1);
  assert.deepEqual(warn.mock.calls[0].arguments, ["Gemini", "commentary", "timeout"]);
  now += 60001;
  assert.equal(await ai.commentary(delivery(b, 6)), "A maximum · Kolkata 12/0");
});

test("local updates handle over totals, last ball and a winning wide", async t => {
  const ai = await import("./ai.js?context");
  t.mock.method(globalThis, "fetch", async () => reply("Made-up result"));
  t.mock.method(console, "warn", () => {});
  let b;
  for (let i = 0; i < 6; i++) b = delivery(b, i === 0 ? 1 : 0);
  assert.equal(await ai.commentary(b), "Match update: Dot ball · Kolkata 1/0 · 1 run from the over");
  while (!b.end) b = delivery(b, 0);
  assert.match(await ai.commentary(b), /Innings complete$/);
  b = delivery(b, 1);
  while (b.balls < 119) b = delivery(b, 0);
  assert.match(await ai.commentary(b), /Need 1 from 1 ball$/);
  assert.equal(await ai.commentary(delivery(b, "Wd")), "Match update: Wide called · Mumbai 2/0 · Target reached");
});

test("a moderation outage logs only the failure category and cannot allow chat", async t => {
  const ai = await import("./ai.js?moderation");
  const warn = t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => new Response("private", { status: 503 }));
  await assert.rejects(ai.moderate("private message"), /HTTP 503/);
  assert.deepEqual(warn.mock.calls[0].arguments, ["Gemini", "moderation", "HTTP 503"]);
});

test("weather and winner forecasts never use a match fact or call a model", async t => {
  const request = t.mock.method(globalThis, "fetch", async () => { throw Error("unexpected"); });
  assert.equal(await answer("What is the weather?", rows), refusal);
  assert.equal(await answer("Who will win?", rows), refusal);
  assert.equal(request.mock.callCount(), 0);
});

test("automatic commentary respects zero and counts failed attempts against the limit", async t => {
  t.mock.method(console, "warn", () => {});
  const request = t.mock.method(globalThis, "fetch", async () => Response.json({ candidates: [] }));
  const clock = t.mock.method(Date, "now", () => 1);
  try {
    process.env.GEMINI_COMMENTARY_LIMIT = "0";
    const local = await import("./ai.js?off");
    assert.match(await local.commentary(first), /Kolkata 1\/0/);
    assert.equal(request.mock.callCount(), 0);
    process.env.GEMINI_COMMENTARY_LIMIT = "1";
    const limited = await import("./ai.js?capped");
    await limited.commentary(first);
    clock.mock.mockImplementation(() => 70000);
    await limited.commentary(delivery(first, 6));
    assert.equal(request.mock.callCount(), 1);
  } finally {
    process.env.GEMINI_COMMENTARY_LIMIT = "9";
  }
});
