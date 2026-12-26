import WebSocket from "ws";
import assert from "node:assert/strict";
const host = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const socket = host.replace(/^http/, "ws") + "/ws?matchId=demo&since=";
import { once } from "node:events";
import https from "node:https";

// Use a monotonic clock even if Windows syncs its clock during the test.
const origin = Date.now() - performance.now();
const now = () => origin + performance.now();
const signal = AbortSignal.timeout(190000);
async function get(path) {
  const r = await fetch(host + "/api/" + path, { signal, cache: "no-store" });
  assert(r.ok, path + " HTTP " + r.status);
  return r.json();
}

// Server time minus client time is bounded by request send and receive.
let low = -Infinity, high = Infinity;
async function clock() {
  const sent = now();
  const r = await fetch(host + "/api/health", { signal, cache: "no-store" });
  const received = now();
  assert.deepEqual(await r.json(), { status: "ok" });
  const t = Number(r.headers.get("x-server-time"));
  assert(t > 0, "Deploy the updated server.js first (missing X-Server-Time)");
  low = Math.max(low, t - received - 1);
  high = Math.min(high, t - sent + 1);
  assert(low <= high, "Clock changed during probe. Retry.");
  return t;
}

const clients = [];
const timeout = setTimeout(() => { throw Error("Probe timed out"); }, 190000);
function connect(from) {
  const started = now();
  const ws = new WebSocket(socket + from, host.startsWith("https:") ?
    { agent: https.globalAgent } : {});
  const c = { ws, events: [], opening: once(ws, "open") };
  clients.push(c);
  ws.on("error", error => { throw error; });
  ws.once("open", () => { c.openMs = now() - started; });
  ws.on("message", raw => {
    const received = now();
    const b = JSON.parse(raw);
    if (b.type !== "ball") return;
    assert.equal(b.seq, from + c.events.length + 1, "Missing or duplicate ball");
    assert(Number.isFinite(b.at));
    c.events.push({ seq: b.seq, at: b.at, received });
  });
  return c;
}
async function waitFor(c, ready) {
  while (!ready()) {
    assert.equal(c.ws.readyState, WebSocket.OPEN, "Socket closed early");
    await once(c.ws, "message", { signal });
  }
}
try {
  await clock();
  const start = (await get("matches")).matches[0].last.seq;
  const group = Array.from({ length: 50 }, () => connect(start));
  await Promise.all(group.map(c => c.opening));
  console.log("Slowest socket opening (ms)", Math.ceil(Math.max(...group.map(c => c.openMs))));
  // Every socket is open before this server-side boundary. Keep checking
  // sequence continuity even for the earlier replayed / warm-up messages.
  const boundary = await clock();
  const live = c => c.events.filter(b => b.at > boundary);
  await Promise.all(group.map(c => waitFor(c, () => live(c).length >= 5)));
  const rows = group.map(c => live(c).slice(0, 5));
  assert(group.every(c => c.ws.readyState === WebSocket.OPEN));
  for (const c of group) c.ws.close();
  await clock();
  await clock();
  console.log("Server minus client clock (ms)", Math.floor(low), "to", Math.ceil(high));
  const stats = rows[0].map(({ seq, at }, i) => {
    const delays = rows.map(row => {
      assert.equal(row[i].seq, seq);
      assert.equal(row[i].at, at);
      return row[i].received - at;
    });
    return { seq, clients: delays.length,
      lowerMs: Math.floor(Math.max(0, Math.min(...delays) + low)),
      upperMs: Math.ceil(Math.max(...delays) + high) };
  });
  console.table(stats);
  // Reconnect two balls behind and wait for a delivery beyond the snapshot.
  const latest = (await get("matches")).matches[0].last.seq;
  const from = latest - 2;
  const replay = connect(from);
  await replay.opening;
  const snapshot = (await get("matches")).matches[0].last.seq;
  await waitFor(replay, () => replay.events.length >= snapshot - from + 1);
  const seqs = replay.events.map(b => b.seq);
  replay.ws.close();
  const { balls } = await get("matches/demo/balls?since=" + from);
  assert.deepEqual(seqs, balls.slice(0, seqs.length).map(b => b.seq));
  console.log("Replay and live handoff agree with HTTP history");
  const worst = Math.max(...rows.flat().map(b => b.received - b.at));
  assert(worst + high < 1000, worst + low >= 1000 ?
    "Live latency exceeded limit" : "Inconclusive: clock uncertainty overlaps 1 second");
  console.log("PASS: 50 clients x 5 live balls, upper bound under 1000 ms");
} finally {
  clearTimeout(timeout);
  for (const { ws } of clients) if (ws.readyState !== WebSocket.CLOSED) ws.terminate();
}
