// Run with node check-predictions.js. Uses only a fresh local database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fork } from "node:child_process";
import { once } from "node:events";
import { MongoClient } from "mongodb";

const url = "mongodb://127.0.0.1:27017/krikbuzz_test_" + randomUUID();
const mongo = await MongoClient.connect(url, { serverSelectionTimeoutMS: 5000 });
const db = mongo.db();
let child, base;
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const done = once(child, "exit");
  child.kill();
  await done;
}
async function start(local = "1") {
  child = fork(new URL("./server.js", import.meta.url), [], {
    env: { ...process.env, NODE_ENV: "test", PORT: "0", MONGODB_URI: url, GEMINI_API_KEY: "", LOCAL_CHAT: local },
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
const chat = (token, text) => post("/matches/demo/chat", { text }, token);
const users = db.collection("users");
try {
  await start();
  const a = (await fan("Amber")).body.token, b = (await fan("Blue")).body.token;
  assert.ok(a && b);
  assert.equal((await chat(a, "")).code, 400);
  const race = await Promise.all([chat(a, "fuk"), chat(a, "idiot")]);
  assert.deepEqual(race.map(x => x.code), [422, 422]);
  assert.deepEqual(race.map(x => x.body.policy.count).sort(), [1, 2]);
  assert.equal((await chat(a, "f.u.k")).code, 422);
  assert.equal((await chat(b, "Great bowling!")).code, 200);
  assert.equal(await db.collection("chats").countDocuments(), 1);
  await stop();
  await start();
  assert.equal((await chat(a, "Good shot!")).code, 403);
  const status = await fetch(base + "/matches/demo/chat/status", { headers: { Authorization: "Bearer " + a } });
  assert.ok((await status.json()).remaining > 0);
  await users.updateOne({ name: "Amber" }, { $set: { "chatPolicy.until": Date.now() - 1 } });
  assert.equal((await chat(a, "Good shot!")).code, 200);
  console.log("PASS: concurrent warnings, account isolation, restart, expiry and chat recovery");
  assert.equal((await post("/matches/demo/simulate", {}, a)).code, 403);
  await users.updateOne({ name: "Amber" }, { $set: { role: "admin" } });
  assert.equal((await post("/matches/demo/simulate", {}, a)).code, 200);
  await stop();
  await start("0");
  assert.equal((await chat(b, "Great shot!")).code, 503);
  assert.equal((await users.findOne({ name: "Blue" })).chatPolicy, undefined);
  await db.collection("sessions").updateMany({}, { $set: { expires: new Date(0) } });
  assert.equal((await chat(a, "Great shot!")).code, 401);
  console.log("PASS: admin permissions, no provider penalty, expired session");
} finally {
  await stop();
  try { await db.dropDatabase(); } finally { await mongo.close(); }
}
