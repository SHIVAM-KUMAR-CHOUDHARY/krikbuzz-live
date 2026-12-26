// Run with node check-predictions.js. Uses only a fresh local database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { once } from "node:events";
import { MongoClient } from "mongodb";
import { delivery } from "./game.js";

const url = "mongodb://127.0.0.1:27017/krikbuzz_test_" + randomUUID();
const mongo = await MongoClient.connect(url, { serverSelectionTimeoutMS: 5000 });
const db = mongo.db();
const picks = db.collection("picks");
let child, base;
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const done = once(child, "exit");
  child.kill();
  await done;
}
async function start() {
  child = fork(new URL("./server.js", import.meta.url), [], {
    env: { ...process.env, NODE_ENV: "test", PORT: "0", MONGODB_URI: url, GEMINI_API_KEY: "" },
  });
  const [msg] = await once(child, "message", { signal: AbortSignal.timeout(10000) });
  base = "http://127.0.0.1:" + msg.port + "/api";
}
async function post(path, body, token = "") {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  return { code: res.status, body: await res.json() };
}
const fan = name => post("/auth/signup", {
  name, email: name + "@example.org", password: randomUUID(),
});
const predict = (token, bucket, over = 2, round = 1) =>
  post("/matches/demo/predictions", { round, innings: 1, over, bucket }, token);
let last;
async function append(...outcomes) {
  for (const x of outcomes) {
    last = delivery(last, x, {winner:"Kolkata", decision:"bat"});
    await db.collection("balls").insertOne({ ...last });
  }
}
try {
  await append(0, 0, 0, 0, 0, 0);
  await start();
  const a = (await fan("A")).body.token;
  const b = (await fan("B")).body.token;
  assert(a && b);
  assert.equal((await fan("A")).body.error, "Email already registered.");
  assert.equal((await predict(a, "0-5", 2, 0)).code, 409);
  const race = await Promise.all([predict(a, "0-5"), predict(a, "11+")]);
  assert.deepEqual(race.map(r => r.code).sort(), [200, 409]);
  assert.match(race.find(r => r.code === 409).body.error, /already submitted/);
  assert.equal(await picks.countDocuments(), 1);
  const saved = (await picks.findOne()).bucket;
  assert.equal(saved, race.find(r => r.code === 200).body.bucket);
  assert.equal((await predict(b, "6-10")).code, 200);
  console.log("PASS: two concurrent submissions, one stored choice, second fan accepted");
  await stop();
  await append("Wd");
  await start();
  const c = (await fan("C")).body.token;
  const late = await predict(c, "0-5");
  assert.equal(late.code, 409);
  assert.match(late.body.error, /already started/);
  assert.equal((await predict(c, "0-5", 3)).code, 200);
  assert.equal(await picks.countDocuments({ over: 2 }), 2);
  console.log("PASS: a wide locks over 2 while over 3 remains open");
  await stop();
  await append(1, 1, 1, 1, 1, 1);
  await start();
  const { leaderboard } = await (await fetch(base + "/matches/demo/leaderboard")).json();
  assert.deepEqual(leaderboard.map(r => [r.name, r.points]), [["B", 10], ["A", 3]]);
  console.log("PASS: 7 runs, exact 10 points, adjacent 3, pending pick excluded");
  await stop();
  await append(...Array(102).fill(0));
  assert.equal(last.overs, "19.0");
  await start();
  assert.equal((await predict(a, "11+", 20)).code, 200);
  assert.equal((await predict(b, "11+", 21)).code, 400);
  console.log("PASS: accepts over 20 and rejects over 21");
  await stop();
  const old = {...last, seq:last.seq+1, round:2, innings:2, maxOvers:5, balls:10, overs:"1.4", over:2, toss:null};
  await db.collection("balls").insertOne({...old});
  await start();
  const snapshot = async () => (await (await fetch(base + "/matches")).json()).matches[0].last;
  const fresh = await snapshot();
  assert.deepEqual([fresh.round,fresh.seq,fresh.innings,fresh.maxOvers],[3,old.seq+1,1,20]);
  const opening = await db.collection("matchTosses").findOne({_id:fresh.round});
  assert.deepEqual(opening.toss,fresh.toss);
  assert.ok(opening.at <= fresh.at);
  assert.equal(fresh.toss.winner, fresh.teams[fresh.toss.decision==="bat" ? 0 : 1]);
  assert.equal((await db.collection("balls").findOne({seq:old.seq})).maxOvers,5);
  await stop();
  await start();
  const resumed = await snapshot();
  assert.equal(resumed.seq,fresh.seq);
  assert.equal(await db.collection("matchTosses").countDocuments(),1);
  assert.deepEqual(resumed.toss,fresh.toss);
  console.log("PASS: saved five-over chase retired, T20 toss survives restart");
} finally {
  await stop();
  try { await db.dropDatabase(); } finally { await mongo.close(); }
}
