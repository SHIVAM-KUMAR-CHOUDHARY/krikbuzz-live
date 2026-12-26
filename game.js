import { fixture, teamsFor } from "./fixtures.js";
export const oversPerInnings = 20;
// Rows created before the format upgrade belong to a five-over round.
export const oversFor = b => b ? (b.maxOvers ?? 5) : oversPerInnings;
// An unfinished first innings can grow, but the chase must match the first innings.
export const predictionLimit = b =>
  !b || (b.innings === 1 && !b.end) || (b.innings === 2 && b.end)
    ? oversPerInnings : oversFor(b);

export function matchRates(b) {
  const remaining = Math.max(0, 6 * oversFor(b) - b.balls);
  const current = b.balls ? (6 * b.total / b.balls).toFixed(2) : "—";
  const required = b.target && !b.end && remaining
    ? (6 * (b.target - b.total) / remaining).toFixed(2) : "—";
  return { remaining, current, required };
}

export function tossFor(round, random = Math.random) {
  const [a, b] = fixture(round);
  return { winner: random() < .5 ? a : b, decision: random() < .5 ? "bat" : "field" };
}
// Only the live generator rolls forward. Never rewrite a historical delivery.
export function needsNewMatch(last) {
  if (!last) return false;
  const {toss, teams, innings, team, maxOvers} = last;
  if (maxOvers !== oversPerInnings || !toss || !["bat","field"].includes(toss.decision)) return true;
  return !Array.isArray(teams) || teams.length !== 2 || teams[0] === teams[1] ||
    ![1,2].includes(innings) || team !== teams[innings-1] ||
    toss.winner !== teams[toss.decision === "bat" ? 0 : 1];
}
export function openingRound(last) {
  if (!last) return 1;
  return needsNewMatch(last) || (last.innings === 2 && last.end) ? last.round + 1 : null;
}
export function liveDelivery(last, random = Math.random, savedToss = null) {
  const previous = needsNewMatch(last)
    ? { round: last.round, seq: last.seq, innings: 2, end: true }
    : last;
  const { round } = next(previous);
  const toss = previous?.round === round ? null : (savedToss ?? tossFor(round, random));
  const ball = delivery(previous, outcomes[Math.floor(random() * outcomes.length)], toss);
  if (needsNewMatch(ball)) throw Error("Invalid T20 batting order or toss");
  return ball;
}
export const buckets = ["0-5", "6-10", "11+"];
export function points(guess, runs) {
  const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  return [10, 3, 0][Math.abs(buckets.indexOf(guess) - actual)];
}
export function next(b) {
  if (!b) return { round: 1, innings: 1, over: 1 };
  if (b.end)
    return {
      round: b.round + (b.innings === 2 ? 1 : 0),
      innings: 3 - b.innings,
      over: 1,
    };
  return {
    round: b.round,
    innings: b.innings,
    over: b.over + Number(b.complete),
  };
}
// Even a wide or no-ball opens the over and locks its predictions.
export function predictionTarget(last) {
  const target = next(last);
  if (last && !last.end && !last.complete) target.over++;
  return target;
}
export function delivery(prev, outcome, toss = null) {
  const { round, innings, over } = next(prev);
  const maxOvers = predictionLimit(prev);
  const p = prev && !prev.end ? prev : {};
  const legal = !["Wd", "Nb"].includes(outcome);
  const wicket = outcome === "W";
  const runs = legal ? (wicket ? 0 : outcome) : 1;
  const balls = (p.balls || 0) + Number(legal);
  const total = (p.total || 0) + runs,
    wickets = (p.wickets || 0) + Number(wicket);
  const complete = legal && balls % 6 === 0;
  const overRuns = (p.complete ? 0 : p.overRuns || 0) + runs;
  const target = innings === 2 ? p.target || prev.total + 1 : null;
  const end =
    balls >= 6 * maxOvers || wickets === 10 || Boolean(target && total >= target);
  const sameRound = prev?.round === round;
  const teams = sameRound ? teamsFor(prev) : fixture(round);
  if (sameRound) toss = prev.toss ?? null;
  else if (toss && (teams[0] === toss.winner) !== (toss.decision === "bat")) teams.reverse();
  const firstScore = innings === 1 ? null : prev.innings === 1
    ? { total:prev.total, wickets:prev.wickets, overs:prev.overs }
    : prev.firstScore ?? null;
  const team = teams[innings - 1];
  let [a, b] = p.pair || [1, 2];
  const batter = team + " #" + a;
  if (wicket) a = wickets + 2;
  if (legal && runs % 2 === 1) [a, b] = [b, a];
  if (complete) [a, b] = [b, a];
  return {
    type: "ball",
    matchId: "demo",
    maxOvers,
    toss,
    firstScore,
    seq: (prev?.seq || 0) + 1,
    round,
    innings,
    over,
    teams,
    team,
    outcome,
    runs,
    legal,
    wicket,
    balls,
    total,
    wickets,
    complete,
    overRuns,
    target,
    end,
    batter,
    pair: [a, b],
    overs: Math.floor(balls / 6) + "." + (balls % 6),
    rate: balls ? ((6 * total) / balls).toFixed(2) : "0.00",
    at: Date.now(),
  };
}

// Both simulation and the chase estimate use these same weighted outcomes.
export const legacyOutcomes = [0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6, "W", "Wd", "Nb"];

// T20 has more singles and dot balls, and fewer wickets per delivery.
export const outcomes = [0,0,0,0,0,0,0, 1,1,1,1,1,1,1,1, 2,2,2, 3,4,4,6,"W","Wd","Nb"];
export function draw(previous) {
  const pool = predictionLimit(previous) === 5 ? legacyOutcomes : outcomes;
  return pool[Math.floor(Math.random() * pool.length)];
}

// Use the stored closing delivery so restarts cannot reset the interval.
export const cadenceMs = 2400;
export function breakLeft(ball, now = Date.now(), longBreaks = true) {
  if (!ball?.end || !Number.isFinite(ball.at) || needsNewMatch(ball)) return 0;
  const duration = longBreaks ? (ball.innings === 2 ? 120000 : 60000) : cadenceMs;
  return Math.max(0, ball.at + duration - now);
}

export function resultFor(ball) {
  const difference = ball.target - 1 - ball.total;
  if (difference === 0) return {winner:null, description:"Both teams scored " + ball.total};
  const defended = difference > 0;
  const margin = defended ? difference : 10 - ball.wickets;
  const unit = defended ? "run" : "wicket";
  return {
    winner:teamsFor(ball)[defended ? 0 : 1],
    description:"Victory by " + margin + " " + unit + (margin === 1 ? "" : "s"),
  };
}
