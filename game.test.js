import test from "node:test";
import assert from "node:assert/strict";
import { resultFor, breakLeft, liveDelivery, matchRates, tossFor, delivery, points, next } from "./game.js";
delete process.env.GEMINI_API_KEY;
const { answer } = await import("./ai.js");
test("extras count without advancing the over", () => {
  let b = delivery(null, "Wd");
  assert.equal(b.overs, "0.0");
  b = delivery(b, "Nb");
  for (let i = 0; i < 6; i++) b = delivery(b, 1);
  assert.deepEqual(
    [b.seq, b.overs, b.total, b.rate, b.overRuns, next(b).over],
    [8, "1.0", 8, "8.00", 8, 2],
  );
});
test("innings and rounds preserve sequence", () => {
  let b;
  for (let i = 0; i < 10; i++) b = delivery(b, "W");
  assert(b.end);
  b = delivery(b, 1);
  assert.equal(b.target, 1);
  assert(b.end);
  b = delivery(b, 4);
  assert.deepEqual([b.seq, b.innings, b.round, b.total], [12, 1, 2, 4]);
});
test("bucket edges", () => {
  assert.deepEqual(
    [5, 6, 10, 11].map((x) => points("0-5", x)),
    [10, 3, 3, 0],
  );
  assert.equal(points("11+", 11), 10);
});
test("grounded answer excludes extras and refuses forecasts", async () => {
  const b = delivery(null, "Wd");
  assert.match(
    await answer("Who is the top scorer?", [b, delivery(b, 4)]),
    /4 runs/,
  );
  assert.match(await answer("Who will win?", [b]), /can't answer/);
});

test("both T20 innings can reach 120 legal balls with extras and a tie", () => {
  let b;
  for (const innings of [1, 2]) {
    for (let i = 0; i < 120; i++) {
      if (i === 119) {
        b = delivery(b, "Nb");
        assert.equal(b.overs, "19.5");
        assert.equal(b.end, false);
      }
      b = delivery(b, 1);
      assert.equal(b.innings, innings);
      assert.equal(b.end, i === 119);
    }
    assert.equal(b.overs, "20.0");
    assert.equal(b.total, 121);
  }
  assert.equal(b.target, 122);
  assert.equal(delivery(b, 0).round, 2);
});

test("historical five-over scores retain their original format", () => {
  let b = { ...delivery(null, 1), end:true, balls:30, overs:"5.0" };
  delete b.maxOvers;
  assert.equal(b.balls, 30);
  b = delivery(b, 2);
  assert.equal(b.maxOvers, 5);
  assert.ok(b.end);
  const nextBall = delivery(b, 1);
  assert.equal(nextBall.maxOvers, 20);
  assert.equal(nextBall.seq, b.seq + 1);
});

test("delivery arithmetic supports 120 legal balls from a partial score", () => {
  let b = { ...delivery(null, 1), maxOvers:5, balls:29, overs:"4.5", over:5, seq:29 };
  b = delivery(b, 4);
  assert.deepEqual([b.seq,b.total,b.maxOvers,b.end], [30,5,20,false]);
  while (!b.end) b = delivery(b, 0);
  assert.equal(b.balls, 120);
  const c = delivery(b, "Nb");
  assert.equal(c.maxOvers, 20);
  assert.deepEqual(c.firstScore, {total:5,wickets:0,overs:"20.0"});
});

test("both toss winners can bat or field and the toss carries through the chase", () => {
  for (const a of [.1,.9]) for (const d of [.1,.9]) {
    const values = [a,d];
    const toss = tossFor(1, () => values.shift());
    let b = delivery(null, 4, toss);
    assert.equal(toss.winner, a < .5 ? "Kolkata" : "Mumbai");
    assert.equal(b.team === toss.winner, d < .5);
    const batting = b.team;
    while (!b.end) b = delivery(b, 0);
    b = delivery(JSON.parse(JSON.stringify(b)), 1);
    assert.notEqual(b.team, batting);
    assert.deepEqual(b.toss, toss);
    assert.equal(b.target, 5);
  }
});

test("rates use legal balls and only show a required rate for an active chase", () => {
  assert.equal(matchRates(delivery(null, "Wd")).current, "—");
  assert.equal(matchRates(delivery(null, 4)).required, "—");
  const b = {balls:101, total:130, target:167, maxOvers:20};
  assert.deepEqual(matchRates(b), {remaining:19,current:"7.72",required:"11.68"});
  assert.equal(matchRates({...b, end:true}).required, "—");
});

test("live upgrade skips incomplete legacy rounds without mutating stored rows", () => {
  for (const innings of [1,2]) for (const maxOvers of [undefined,5,20]) {
    const old = Object.freeze({round:6,seq:333,innings,maxOvers,toss:null});
    const b = liveDelivery(old, () => 0);
    assert.deepEqual([b.round,b.seq,b.innings,b.over,b.balls,b.maxOvers],[7,334,1,1,1,20]);
    assert.equal(b.toss.winner,b.team);
    assert.equal(b.toss.decision,"bat");
  }
});
test("live T20 keeps the field decision through both full innings and a restart", () => {
  const choices = [0,.75];
  const rng = () => choices.shift() ?? .4;
  let b = liveDelivery(null,rng);
  const toss = b.toss;
  assert.equal(toss.decision,"field");
  assert.equal(toss.winner,b.teams[1]);
  for (let i=1;i<=240;i++) {
    if (i>1) b = liveDelivery(JSON.parse(JSON.stringify(b)),rng);
    assert.equal(b.round,1);
    assert.equal(b.innings,i<=120?1:2);
    assert.equal(b.maxOvers,20);
    assert.deepEqual(b.toss,toss);
    assert.equal(b.end,i%120===0);
  }
  assert.equal(liveDelivery(b,rng).round,2);
});

test("match 209 with no toss and five overs opens a fresh 120-ball innings", () => {
  const old = {round:209, seq:12777, balls:14, innings:1, total:25, maxOvers:5, toss:null};
  const toss = tossFor(210, () => .9);
  let b = liveDelivery(old, () => .4, toss);
  assert.equal(b.round,210);
  assert.equal(b.toss.winner,b.teams[1]);
  assert.equal(b.toss.decision,"field");
  for(let i=1;i<14;i++) b = liveDelivery(b, () => .4);
  assert.equal(b.overs,"2.2");
  assert.equal(matchRates(b).remaining,106);
  assert.equal(b.maxOvers,20);
  assert.equal(liveDelivery({...b,toss:{...toss,decision:"bat"}},()=>0).round,211);
});

test("one minute after 120 legal balls, including after reloading the final delivery", () => {
  let b;
  for (let i=0;i<119;i++) b=liveDelivery(b,()=>.4);
  assert.equal(breakLeft(b,b.at),0);
  b=liveDelivery(b,()=>.4);
  assert.equal(breakLeft(b,b.at),60000);
  const saved=JSON.parse(JSON.stringify(b));
  assert.equal(breakLeft(saved,b.at+59999),1);
  assert.equal(breakLeft(saved,b.at+60000),0);
  assert.equal(breakLeft(saved,b.at+61000),0);
});
test("all out gives a one-minute innings break and a two-minute match break", () => {
  let b;
  for(let i=0;i<10;i++) b=liveDelivery(b,()=>.89);
  assert.equal(b.wickets,10);
  assert.equal(breakLeft(b,b.at+25000),35000);
  b=liveDelivery(b,()=>.4);
  assert.equal(b.innings,2);
  assert.ok(b.end);
  assert.equal(breakLeft(b,b.at),120000);
  const saved = JSON.parse(JSON.stringify(b));
  assert.equal(breakLeft(saved,b.at+119999),1);
  assert.equal(breakLeft(saved,b.at+120000),0);
});
test("a defence, chase and tie show the correct team and margin", () => {
  const b = {teams:["Mumbai","Kolkata"],target:150,wickets:9};
  assert.deepEqual(resultFor({...b,total:148}),{winner:"Mumbai",description:"Victory by 1 run"});
  assert.deepEqual(resultFor({...b,total:153}),{winner:"Kolkata",description:"Victory by 1 wicket"});
  assert.equal(resultFor({...b,total:149}).winner,null);
});

test("continuous mode does not pause across innings or matches", () => {
  let b;
  for(let i=0;i<240;i++){
    b=liveDelivery(b,()=>.4);
    if (b.end) {
      assert.equal(breakLeft(b,b.at,false),2400);
      assert.equal(breakLeft(b,b.at+2400,false),0);
      assert.equal(breakLeft(b,b.at,true),i===119 ? 60000 : 120000);
    }
  }
  assert.equal(liveDelivery(b,()=>.4).round,2);
});
