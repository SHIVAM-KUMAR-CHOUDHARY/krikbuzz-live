import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { next, predictionLimit } from "./game.js";
const root = "http://127.0.0.1:3000/api";
const match = "/matches/demo";
const profile = {
  email: randomUUID() + "@example.org",
  password: randomUUID(),
  name: "Test fan",
  role: "admin",
};
let token;
async function post(path, body, expected) {
  const r = await fetch(root + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, expected, path + " returned " + r.status);
  return r.json();
}
await post(match + "/simulate", {}, 401);
const signup = await post("/auth/signup", profile, 200);
assert.equal(signup.user.role, "fan");
token = (await post("/auth/login", profile, 200)).token;
await post(match + "/simulate", {}, 403);
const b = (await (await fetch(root + "/matches")).json()).matches[0].last;
if (!b.end && !b.complete) {
  await post(
    match + "/predictions",
    { innings: b.innings, over: b.over, bucket: "6-10" },
    409,
  );
}
const pick = next(b);
if (!b.end && !b.complete) pick.over++;
if (pick.over <= predictionLimit(b)) {
  pick.bucket = "6-10";
  await post(match + "/predictions", pick, 200);
  await post(match + "/predictions", pick, 409);
} else console.log("Final over: retry prediction test next innings.");
for (let i = 0; i < 3; i++) await post(match + "/chat", { text: "" }, 400);
for (let i = 0; i < 2; i++) await post(match + "/chat", { text: "idiot" }, 422);
await post(match + "/chat", { text: "hello" }, 429);
const r = await post(
  match + "/ask",
  { question: "Who is the top scorer?" },
  200,
);
assert.match(r.answer, /runs/);
await post("/auth/logout", {}, 200);
await post(match + "/ask", { question: "Score?" }, 401);
// The separate signup session must still work.
token = signup.token;
await post(match + "/simulate", {}, 403);
await post("/auth/logout", {}, 200);
await post("/auth/logout", {}, 401);
console.log("Logout revoked the old token and preserved the other session");
console.log("Local contract checks passed");
