import { fixture, teamsFor } from "./fixtures.js";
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
export function delivery(prev, outcome) {
  const { round, innings, over } = next(prev);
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
    balls === 30 || wickets === 10 || Boolean(target && total >= target);
  const teams = prev?.round === round ? teamsFor(prev) : fixture(round);
  const team = teams[innings - 1];
  let [a, b] = p.pair || [1, 2];
  const batter = team + " #" + a;
  if (wicket) a = wickets + 2;
  if (legal && runs % 2 === 1) [a, b] = [b, a];
  if (complete) [a, b] = [b, a];
  return {
    type: "ball",
    matchId: "demo",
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
export const outcomes = [0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6, "W", "Wd", "Nb"];
