import { teamsFor } from "./fixtures.js";
import { outcomes, legacyOutcomes } from "./game.js";
// Stable display names for the simulator's numbered batters and five rotating bowlers.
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
  Chennai: ["Kavin Raj","Arun Raman","Vijay Kumar","Siva Mani","Surya Dev","Vimal Balan","Naveen Das","Ajay Sekar","Sai Murali","Hari Nair","Raghu Anand"],
  Delhi: ["Akash Malhotra","Nitin Jain","Laksh Saini","Gaurav Dua","Jai Chopra","Rajat Gill","Ved Gulati","Kunal Sethi","Rishabh Kohli","Pranav Bhatt","Lalit Garg"],
  Bengaluru: ["Naman Shetty","Prithvi Rao","Rohan Pai","Varun Reddy","Sahil Gowda","Rahul Iyer","Vivek Hegde","Milan Bhat","Sanjay Rai","Krish Naidu","Jayant Kumar"],
  Hyderabad: ["Charan Reddy","Akhil Rao","Ali Abbas","Anil Raj","Teja Kiran","Manoj Vasu","Salman Mir","Irfan Malik","Karthik Das","Prasad Raju","Nikhil Dev"],
  Jaipur: ["Vikram Singh","Jay Rathore","Mohan Joshi","Nakul Jain","Ritesh Sharma","Piyush Goyal","Abhay Meena","Kamal Yadav","Aryan Gupta","Mayank Seth","Ravi Bora"],
  Ahmedabad: ["Parth Patel","Rohan Vyas","Jatin Shah","Amit Desai","Nilesh Modi","Pratik Dave","Sagar Mehta","Anuj Gandhi","Ketan Bhatt","Vishal Rana","Viral Joshi"],
  Lucknow: ["Abhinav Rai","Samar Pandey","Adit Mishra","Yuvraj Verma","Anas Ali","Raghav Singh","Mayur Tiwari","Shrey Gupta","Kabir Ali","Om Prakash","Vineet Pal"],
  Chandigarh: ["Arsh Gill","Aman Brar","Raj Bedi","Simran Sandhu","Ranvir Sidhu","Manpreet Dhillon","Karan Bajwa","Harsh Sood","Armaan Mann","Gagan Chopra","Sahil Walia"],
};
export function player(id) {
  return id.replace(
    /([A-Z][a-z]+) #(\d+)/g,
    (alias, team, n) => Object.hasOwn(teams,team) ? teams[team][n - 1] || alias : alias,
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
      name: teams[teamsFor(b)[2 - b.innings]][6 + (b.over - 1) % 5],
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
// Incremental rows avoid recursive calls and string-keyed caches on phones.
// For each runs-needed value, store every combination of balls and wickets.
const tables = new Map();
export function chase(need, left, wickets, format = 20) {
  if (need <= 0) return 1;
  if (left <= 0 || wickets <= 0) return 0;
  const pool = format === 5 ? legacyOutcomes : outcomes;
  const stride = format * 6 + 1;
  if (!tables.has(format)) {
    const counts = new Map();
    for (const value of pool) counts.set(value, (counts.get(value) || 0) + 1);
    const scoring = [...counts].filter(([v]) => typeof v === "number" && v > 0);
    tables.set(format, { rows: [new Float64Array(stride * 11).fill(1)], scoring,
      dots: counts.get(0), extras: counts.get("Nb") + counts.get("Wd"), outs: counts.get("W") });
  }
  const { rows, scoring, dots, extras, outs } = tables.get(format);
  for (let r = rows.length; r <= need; r++) {
    const row = new Float64Array(stride * 11);
    const lower = scoring.map(([v]) => rows[Math.max(0, r - v)]);
    for (let w = 1; w <= 10; w++) {
      for (let i = w * stride + 1; i < (w + 1) * stride; i++) {
        let sum = dots * row[i-1] + outs * row[i-stride-1] + extras * rows[r-1][i];
        for (let k = 0; k < scoring.length; k++) sum += scoring[k][1] * lower[k][i-1];
        row[i] = sum / pool.length;
      }
    }
    rows.push(row);
  }
  return rows[need][wickets * stride + left];
}
