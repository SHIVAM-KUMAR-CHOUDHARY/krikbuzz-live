import { outcomes } from "./game.js";
// Stable display names for the simulator's numbered batters and five over slots.
const teams = {
  Kolkata: [
    "Arjun Sen",
    "Dev Roy",
    "Kabir Das",
    "Rishi Pal",
    "Ayan Dey",
    "Rohan Ghosh",
    "Neil Bose",
    "Tuhin Guha",
    "Samir Khan",
    "Vir Shah",
    "Manav Rao",
  ],
  Mumbai: [
    "Aarav Patil",
    "Vihaan Rao",
    "Karan Joshi",
    "Aditya Verma",
    "Dhruv Shah",
    "Yash Desai",
    "Nikhil Jain",
    "Ishan Mehta",
    "Ravi Naik",
    "Aman Kapoor",
    "Om Kulkarni",
  ],
};
export function player(id) {
  return id.replace(
    /(Kolkata|Mumbai) #(\d+)/g,
    (alias, team, n) => teams[team][n - 1] || alias,
  );
}
export function card(rows) {
  const bats = new Map(),
    overs = new Map();
  let extras = 0;
  for (const b of rows) {
    const id = b.batter;
    const bat = bats.get(id) || { id, runs: 0, balls: 0, fours: 0, sixes: 0 };
    if (b.legal) {
      bat.balls++;
      bat.runs += b.runs;
      if (b.outcome === 4) bat.fours++;
      if (b.outcome === 6) bat.sixes++;
    } else extras += b.runs;
    bat.out = b.wicket;
    bats.set(id, bat);
    const over = overs.get(b.over) || {
      number: b.over,
      name: teams[b.team === "Mumbai" ? "Kolkata" : "Mumbai"][5 + b.over],
      balls: 0,
      runs: 0,
      wickets: 0,
    };
    over.balls += Number(b.legal);
    over.runs += b.runs;
    over.wickets += Number(b.wicket);
    overs.set(b.over, over);
  }
  return { bats: [...bats.values()], overs: [...overs.values()], extras };
}

// Exact probability under the demo draw, excluding ties. Extras consume no legal ball.
const memo = new Map();
export function chase(need, left, wickets) {
  if (need <= 0) return 1;
  if (left <= 0 || wickets <= 0) return 0;
  const id = [need, left, wickets].join("/");
  if (memo.has(id)) return memo.get(id);
  let total = 0;
  for (const outcome of outcomes) {
    if (outcome === "W") total += chase(need, left - 1, wickets - 1);
    else if (typeof outcome === "number")
      total += chase(need - outcome, left - 1, wickets);
    else total += chase(need - 1, left, wickets);
  }
  const prob = total / outcomes.length;
  memo.set(id, prob);
  return prob;
}
