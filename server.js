import express from "express";
import { rateLimit } from "express-rate-limit";
import { WebSocketServer } from "ws";
import { MongoClient } from "mongodb";
import { createServer } from "node:http";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { cadenceMs, breakLeft, tossFor, openingRound, needsNewMatch, liveDelivery, predictionLimit, predictionTarget, buckets, points } from "./game.js";
import { registerViolation, chatStatus } from "./chat-policy.js";
import { answer, commentary, moderate, localBlock } from "./ai.js";

const production = process.env.NODE_ENV === "production";
if (production && !process.env.MONGODB_URI) {
  throw new Error("Set MONGODB_URI in the hosting service's runtime variables.");
}
const mongo = await MongoClient.connect(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/krikbuzz",
);
const db = mongo.db();
const [users, sessions, balls, picks, chats] = [
  "users",
  "sessions",
  "balls",
  "picks",
  "chats",
].map((n) => db.collection(n));
await users.createIndex({ email: 1 }, { unique: true });
await sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
await balls.createIndex({ seq: 1 }, { unique: true });
await balls.createIndex({ round: 1, seq: 1 });
await picks.createIndex(
  { round: 1, innings: 1, over: 1, user: 1 },
  { unique: true },
);
// Only committed deliveries enter this window. MongoDB retains the full history.
const windowSize = 64;
const recent = (await balls.find({}, { projection: { _id: 0 } })
  .sort({ seq: -1 }).limit(windowSize).toArray()).reverse();
let last = recent.at(-1);
const app = express(),
  server = createServer(app);
// Opt in only for services reachable exclusively behind a verified single proxy.
if (process.env.TRUST_PROXY_HOPS === "1") app.set("trust proxy", 1);
const hub = new WebSocketServer({ server, path: "/ws", maxPayload: 2048 });
app.use(express.json({ limit: "4kb" }), express.static("public"));
const fail = (res, code, error) => res.status(code).json({ error });
const clean = (x) => (typeof x === "string" ? x.trim() : "");
const hash = (x) => createHash("sha256").update(x).digest("hex");
const derive = (password, salt) =>
  promisify(scrypt)(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
app.get("/api/health", (_, res) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Server-Time", String(Date.now()));
  if (last) res.set("X-Last-Ball-Seq", String(last.seq));
  res.json({ status: "ok" });
});
app.use("/api/auth", rateLimit({ windowMs: 60000, limit: 30 }));
app.post(["/api/auth/signup", "/api/auth/login"], async (req, res) => {
  const { email, password, name } = req.body || {},
    address = clean(email).toLowerCase();
  if (
    !/^\S+@\S+\.\S+$/.test(address) ||
    address.length > 254 ||
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  )
    return fail(res, 400, "Use a valid email and 8–128 character password.");
  let u;
  if (req.path.endsWith("signup")) {
    if (!clean(name) || name.length > 40)
      return fail(res, 400, "Enter a name up to 40 characters.");
    const salt = randomBytes(16).toString("hex");
    u = {
      email: address,
      name: clean(name),
      role: "fan",
      salt,
      password: (await derive(password, salt)).toString("hex"),
    };
    await users.insertOne(u);
  } else {
    u = await users.findOne({ email: address });
    if (
      !u ||
      !timingSafeEqual(
        await derive(password, u.salt),
        Buffer.from(u.password, "hex"),
      )
    )
      return fail(res, 401, "Invalid credentials");
  }
  const token = randomBytes(32).toString("hex");
  await sessions.insertOne({
    _id: hash(token),
    user: u._id,
    expires: new Date(Date.now() + 86400000),
  });
  res.json({
    token,
    user: { id: u._id, name: u.name, email: u.email, role: u.role },
  });
});
async function auth(req, res, nextFn) {
  const value = req.get("authorization") || "";
  const s =
    value.startsWith("Bearer ") &&
    (await sessions.findOne({
      _id: hash(value.slice(7)),
      expires: { $gt: new Date() },
    }));
  req.user = s && (await users.findOne({ _id: s.user }));
  if (!req.user) return fail(res, 401, "Please sign in again.");
  req.sessionId = s._id;
  nextFn();
}
app.post("/api/auth/logout", auth, async (req, res) => {
  // Revoke only the session used for this request.
  await sessions.deleteOne({ _id: req.sessionId, user: req.user._id });
  res.json({ signedOut: true });
});
const path = "/api/matches/demo";
app.get("/api/matches", (_, res) =>
  res.set("Cache-Control","no-store").json({ format:"T20", matches: [{ id: "demo", last }] }),
);
app.get(path + "/history", async (_, res) => {
  // Select completed rounds only. An upgrade can leave a partial round in storage.
  const snapshot = last;
  const end = snapshot ? snapshot.round - Number(!(snapshot.innings === 2 && snapshot.end)) : 0;
  const projection = { _id: 0, round: 1, maxOvers: 1, toss: 1, seq: 1, innings: 1, end: 1, team: 1, teams: 1,
    runs: 1, total: 1, wickets: 1, over: 1, overs: 1, batter: 1, legal: 1,
    outcome: 1, wicket: 1, at: 1 };
  const finished = end > 0 ? await balls.find(
    { round: { $lte:end }, innings:2, end:true }, { projection:{ _id:0, round:1 } }
  ).sort({round:-1, seq:-1}).limit(10).toArray() : [];
  const rows = finished.length ? await balls.find(
    { round: { $in:finished.map(row => row.round) } }, { projection },
  ).sort({ round: 1, seq: 1 }).toArray() : [];
  res.set("Cache-Control", "no-store").json({ balls: rows });
});
app.get(path + "/round", async (_, res) => {
  const snapshot = last;
  const rows = snapshot ? await balls.find(
    { round: snapshot.round, seq: { $lte: snapshot.seq } },
    { projection: { _id: 0, line: 0 } },
  ).sort({ seq: 1 }).toArray() : [];
  res.set("Cache-Control", "no-store").json({ balls: rows });
});
const cursor = (x) =>
  /^\d+$/.test(x ?? "0") && Number.isSafeInteger(Number(x ?? 0))
    ? Number(x ?? 0)
    : -1;
const history = (since, until) =>
  balls
    .find({ seq: { $gt: since, $lte: until } }, { projection: { _id: 0 } })
    .sort({ seq: 1 });
app.get(path + "/balls", async (req, res) => {
  const since = cursor(req.query.since);
  if (since < 0) return fail(res, 400, "Invalid sequence");
  res.json({ balls: await history(since, last?.seq || 0).toArray() });
});
function send(ws, x) {
  if (ws.readyState === 1) ws.send(JSON.stringify(x));
}
function broadcast(x) {
  for (const ws of hub.clients) {
    if (ws.bufferedAmount > 4000000) {
      ws.close(1013);
      continue;
    }
    if (ws.pending) ws.pending.push(x);
    else send(ws, x);
  }
}
hub.on("connection", async (ws, req) => {
  const q = new URL(req.url, "http://localhost").searchParams,
    since = cursor(q.get("since"));
  const high = last?.seq || 0;
  if (q.get("matchId") !== "demo" || since < 0 || since > high)
    return ws.close(1008);
  if (pauseLeft()) send(ws, intervalMessage());
  // No database round trip when a fan is already up to date.
  if (since === high) return;
  const missing = high - since;
  if (missing <= recent.length) {
    const replay = recent.slice(-missing);
    if (replay.every((b, i) => b.seq === since + i + 1)) {
      // Synchronous sends queue these frames before the next live tick.
      for (const b of replay) send(ws, b);
      return;
    }
  }
  // Buffer live events before awaiting Mongo. Drain only after replay.
  ws.pending = [];
  try {
    for await (const b of history(since, high)) {
      if (ws.readyState !== 1) return;
      while (ws.bufferedAmount > 500000 && ws.readyState === 1)
        await new Promise((r) => setTimeout(r, 10));
      send(ws, b);
    }
    for (const event of ws.pending) send(ws, event);
    ws.pending = null;
  } catch {
    ws.close(1011);
  }
});
async function leaderboard() {
  return picks
    .aggregate([
      { $match: { points: { $exists: true } } },
      {
        $group: {
          _id: "$user",
          name: { $first: "$name" },
          points: { $sum: "$points" },
        },
      },
      { $sort: { points: -1, _id: 1 } },
      { $limit: 50 },
    ])
    .toArray();
}
app.get(path + "/leaderboard", async (_, res) =>
  res.json({ leaderboard: await leaderboard() }),
);
// One process serializes prediction checks and ball commits.
let tail = Promise.resolve();
function serial(fn) {
  const job = tail.then(fn);
  tail = job.catch(() => {});
  return job;
}
app.post(path + "/predictions", auth, (req, res) =>
  serial(async () => {
    const { innings, over, bucket } = req.body || {};
    if (
      !buckets.includes(bucket) ||
      ![1, 2].includes(innings) ||
      !Number.isInteger(over) ||
      over < 1 ||
      over > predictionLimit(last)
    )
      return fail(res, 400, "Invalid prediction");
    const n = predictionTarget(last);
    if (req.body.round !== undefined && req.body.round !== n.round)
      return fail(res, 409, "This round has ended.");
    if (last && !last.end && innings === last.innings && over === last.over)
      return fail(res, 409, "This over has already started.");
    if (innings !== n.innings || over !== n.over)
      return fail(res, 409, "Prediction window closed");
    const pick = {
      round: n.round,
      innings,
      over,
      bucket,
      user: req.user._id,
      name: req.user.name,
    };
    await picks.insertOne(pick);
    res.json(pick);
  }),
);
async function settle(b) {
  if (!b || !(b.end || b.complete)) return;
  const { round, innings, over } = b;
  await picks.bulkWrite(
    buckets.map((bucket) => ({
      updateMany: {
        filter: { round, innings, over, bucket },
        update: { $set: { points: points(bucket, b.overRuns) } },
      },
    })),
  );
  broadcast({ type: "board", leaderboard: await leaderboard() });
}
const longBreaks = process.env.MATCH_BREAKS === "long";
function pauseLeft() {
  return breakLeft(last, Date.now(), longBreaks);
}
function intervalMessage() {
  return { type:"interval", seq:last.seq, continuous:!longBreaks, remainingMs:pauseLeft() };
}
// Commit one simulated toss per round before generating its first outcome.
// The unique round ID makes retries and overlapping deployments share the decision.
async function tick() {
  if (pauseLeft()) {
    broadcast(intervalMessage());
    return null;
  }
  const round = openingRound(last);
  let savedToss = null;
  if (round !== null) {
    const opening = await db.collection("matchTosses").findOneAndUpdate(
      { _id:round }, { $setOnInsert: { toss:tossFor(round), at:Date.now() } },
      { upsert:true, returnDocument:"after", includeResultMetadata:false }
    );
    savedToss = opening.toss;
  }
  const candidate = liveDelivery(last, Math.random, savedToss);
  let b = candidate;
  try {
    await balls.insertOne({ ...candidate });
  } catch (err) {
    // During a redeploy the previous process may have committed this
    // sequence after our startup read. Only replay the actual stored ball.
    if (err.code !== 11000 || err.keyPattern?.seq !== 1) throw err;
    b = await balls.findOne({ seq: candidate.seq }, { projection: { _id: 0 } });
    if (!b || b.type !== "ball" || b.matchId !== candidate.matchId) throw err;
    if (needsNewMatch(b)) {
      console.error("Another server is writing incompatible scores. Stop the old KrikBuzz server and restart.");
      throw Error("Conflicting legacy writer");
    }
    console.warn("Recovered committed ball", b.seq);
  }
  const writtenAt = Date.now();
  last = b;
  recent.push(b);
  if (recent.length > windowSize) recent.shift();
  broadcast(b);
  if (pauseLeft()) broadcast(intervalMessage());
  const writeMs = writtenAt - b.at;
  if (hub.clients.size || writeMs >= 500) {
    console.log("Ball", b.seq, "Mongo write ms", writeMs,
      "broadcast queue ms", Date.now() - writtenAt, "sockets", hub.clients.size);
  }
  if (b === candidate) commentary(b)
    .then(async (line) => {
      if (!line) return;
      await balls.updateOne({ seq: b.seq }, { $set: { line } });
      b.line = line;
      broadcast({ type: "line", seq: b.seq, line });
    })
    .catch((e) => console.warn(e.message));
  await settle(b);
  return b;
}
app.post(path + "/simulate", auth, (req, res) =>
  req.user.role === "admin"
    ? serial(tick).then(b => b ? res.json(b) : fail(res,409,last.innings === 2 ? "Next match starts after the two-minute break." : "Innings break in progress."))
    : fail(res, 403, "Admin only"),
);
const limits = new Map();
function limit(scope, max, window) {
  return (req, res, go) => {
    const key = scope + req.user._id,
      now = Date.now();
    const times = (limits.get(key) || []).filter((t) => t > now - window);
    if (times.length >= max)
      return fail(res, 429, "Too many requests. Please wait.");
    limits.set(key, [...times, now]);
    go();
  };
}
setInterval(() => {
  for (const [k, v] of limits)
    if (v.at(-1) < Date.now() - 60000) limits.delete(k);
}, 60000);
app.get(path + "/chat", async (_, res) =>
  res.json({
    messages: (
      await chats.find().sort({ _id: -1 }).limit(30).toArray()
    ).reverse().filter(m => !localBlock(m.text)),
  }),
);
function rejectChat(res, status, blocked = false) {
  if (status.remaining) res.set("Retry-After", String(Math.ceil(status.remaining / 1000)));
  return res.status(blocked ? 422 : 403).json({
    error: status.message, policy: status,
  });
}
app.get(path + "/chat/status", auth, (req, res) =>
  res.set("Cache-Control", "private, no-store").json(chatStatus(req.user.chatPolicy)),
);
app.post(path + "/chat", auth, (req, res, next) => {
  const status = chatStatus(req.user.chatPolicy);
  if (status.remaining) return rejectChat(res, status);
  next();
}, limit("chat", 5, 10000), async (req, res) => {
  const text = clean(req.body?.text);
  if (!text || text.length > 300)
    return fail(res, 400, "Enter 1–300 characters.");
  const decision = await moderate(text).catch(() => null);
  if (decision === "BLOCK")
    return rejectChat(res, await registerViolation(users, req.user), true);
  if (decision !== "ALLOW" && (production || process.env.LOCAL_CHAT !== "1" || process.env.GEMINI_API_KEY))
    return fail(res, 503, "AI moderation unavailable. Try later.");
  // A different session may have triggered a suspension while Gemini was responding.
  const current = await users.findOne({ _id: req.user._id }, { projection: { chatPolicy: 1 } });
  if (!current) return fail(res, 401, "Please sign in again.");
  const status = chatStatus(current.chatPolicy);
  if (status.remaining) return rejectChat(res, status);
  const msg = { type: "chat", name: req.user.name, text };
  await chats.insertOne(msg);
  broadcast(msg);
  res.json(msg);
});
app.post(path + "/ask", auth, limit("ask", 10, 60000), async (req, res) => {
  const question = clean(req.body?.question);
  if (!question || question.length > 200)
    return fail(res, 400, "Enter a short question.");
  const rows = await balls
    .find({ round: last.round, seq: { $lte: last.seq } })
    .sort({ seq: 1 })
    .toArray();
  res.json({ answer: await answer(question, rows), seq: rows.at(-1).seq });
});
app.use((err, req, res, nextFn) => {
  if (err.code === 11000) {
    if (req.path === path + "/predictions")
      return fail(res, 409, "You have already submitted a prediction for this over.");
    if (req.path === "/api/auth/signup")
      return fail(res, 409, "Email already registered.");
    return fail(res, 409, "Duplicate record.");
  }
  if (err.status === 400) return fail(res, 400, "Invalid JSON");
  console.error(err.name);
  fail(res, 500, "Request failed");
});
await settle(last);
// Commit a valid T20 opener before serving the first snapshot.
if (!last || needsNewMatch(last)) await tick();
// The integration test starts a private server on a random port with a fixed score.
const fixture = process.env.NODE_ENV === "test" && process.env.PORT === "0";
if (fixture) {
  server.listen(0, "127.0.0.1", () => process.send?.({ port: server.address().port }));
} else {
  server.listen(process.env.PORT || 3000, () => {
    console.log("Krikbuzz ready on port", server.address().port);
    console.log("T20 | 20 overs each | Match",last.round,"|",last.toss.winner,"won the toss and decided to",last.toss.decision);
  });
  function schedule() {
    // Keep sockets alive during the interval and wake at its exact deadline.
    const wait = pauseLeft();
    // Account for time spent writing the ball and settling the previous over.
    const delay = Math.max(0, cadenceMs - (Date.now() - last.at));
    setTimeout(() => serial(tick).then(schedule, e => {
      console.error("Tick failed after", last?.seq, e.name, e.code, e.codeName);
      setTimeout(schedule, cadenceMs);
    }), wait ? Math.min(wait, 3000) : delay);
  }
  schedule();
}
