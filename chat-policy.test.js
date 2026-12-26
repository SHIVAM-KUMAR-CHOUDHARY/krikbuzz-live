import test from "node:test";
import assert from "node:assert/strict";
import { strike, chatStatus, muteMs } from "./chat-policy.js";
import { localBlock } from "./ai.js";

test("misspelled and separated profanity is blocked without blocking cricket criticism", () => {
  for (const text of ["What the fuk is this", "F.U.K", "f u c k", "f\u200buk", "idiot"])
    assert.equal(localBlock(text), true);
  for (const text of ["Mumbai needs to improve its bowling.", "Fukuoka", "I disagree."])
    assert.equal(localBlock(text), false);
});
test("two warnings then a fixed 30-minute chat suspension and a clean restart", () => {
  const a = strike(undefined, 1), b = strike(a, 2), c = strike(b, 3);
  assert.equal(chatStatus(a, 1).count, 1);
  assert.match(chatStatus(b, 2).message, /Final warning/);
  assert.equal(chatStatus(c, 3).remaining, 1800000);
  assert.deepEqual(strike(c, 5), c);
  assert.equal(chatStatus(c, 3 + muteMs).remaining, 0);
  assert.deepEqual(strike(c, 3 + muteMs).flags, [3 + muteMs]);
});
test("warnings age out independently after 24 hours", () => {
  const old = { flags: [1, 2] };
  assert.equal(chatStatus(old, 86400001).count, 1);
  assert.deepEqual(strike(old, 86400001).flags, [2, 86400001]);
});
