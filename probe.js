import WebSocket from "ws";
import assert from "node:assert/strict";
const host = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const socket = host.replace(/^http/, "ws") + "/ws?matchId=demo&since=";
async function get(p) {
  return (await fetch(host + "/api/" + p)).json();
}
assert.deepEqual(await get("health"), { status: "ok" });
const start = (await get("matches")).matches[0].last.seq;
function read(from, n) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(socket + from);
    const result = [];
    const timeout = setTimeout(() => {
      ws.terminate();
      reject(Error("Timeout"));
    }, 30000);
    ws.on("error", reject);
    ws.on("message", (raw) => {
      const b = JSON.parse(raw);
      if (b.type !== "ball" || result.length === n) return;
      assert.equal(b.seq, from + result.length + 1);
      result.push({ seq: b.seq, lag: Date.now() - b.at });
      if (result.length === n) {
        clearTimeout(timeout);
        ws.close();
        resolve(result);
      }
    });
  });
}
const all = await Promise.all(Array.from({ length: 50 }, () => read(start, 5)));
const max = Math.max(...all.flat().map((x) => x.lag));
console.log("50 clients × 5 consecutive balls, max observed delay (ms)", max);
const replay = await read(start + 1, 5);
const { balls } = await get("matches/demo/balls?since=" + (start + 1));
assert.deepEqual(
  replay.map((x) => x.seq),
  balls.slice(0, 5).map((x) => x.seq),
);
console.log("Replay and live handoff agree with HTTP history");
assert(max >= 0 && max < 1000, "Check clocks, latency and deployment");
