import { teamsFor } from "./fixtures.js";
import React, { useEffect, useState } from "react";
import { card, player } from "./stats.js";

export function Scorecard({ feed }) {
  const last = feed.at(-1);
  const [history, save] = useState([]);
  const [error, fail] = useState(false);
  const [retry, refresh] = useState(0);

  useEffect(() => {
    let active = true;
    fail(false);
    fetch("/api/matches/demo/round", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((x) => {
        if (active) x.balls[0]?.round === last.round ? save(x.balls) : fail(true);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [last.round, retry]);
  useEffect(() => {
    save((old) => !old.length ? old :
      Array.from(
        new Map(
          [...old, ...feed]
            .filter((x) => x.round === last.round)
            .map((x) => [x.seq, x]),
        ).values(),
      ).sort((a, b) => a.seq - b.seq),
    );
  }, [feed]);
  const all = Array.from(
    new Map(
      [...history, ...feed]
        .filter((x) => x.round === last.round && x.seq <= last.seq)
        .map((x) => [x.seq, x]),
    ).values(),
  ).sort((a, b) => a.seq - b.seq);
  if (error || !all.length || all.some((x, i) => i && x.seq !== all[i - 1].seq + 1))
    return (
      <p>
        Full scorecard unavailable.{" "}
        <button onClick={() => refresh(retry + 1)}>Retry</button>
      </p>
    );
  if (!history.length || history[0].round !== last.round)
    return <p>Loading scorecard…</p>;
  return <Innings all={all} />;
}

export function Innings({all}) {
  const last = all.at(-1);
  const [team, choose] = useState(last.innings);
  const innings = Math.min(team, last.innings);
  const rows = all.filter((x) => x.innings === innings);
  const b = rows.at(-1);
  const { bats, overs, extras } = card(rows);
  const grouped = new Map();
  for (const x of overs) {
    const bowler = grouped.get(x.name) || { name:x.name, balls:0, runs:0, wickets:0 };
    bowler.balls += x.balls;
    bowler.runs += x.runs;
    bowler.wickets += x.wickets;
    grouped.set(x.name, bowler);
  }
  const max = Math.max(1, ...overs.map((x) => x.runs));
  return (
    <div className="card">
      <div className="row">
        {teamsFor(last).map((t, i) => (
          <button
            key={t}
            disabled={last.innings < i + 1}
            onClick={() => choose(i + 1)}
            aria-pressed={innings === i + 1}
          >
            {t}
          </button>
        ))}
      </div>
      <h3>
        {b.team} &nbsp; {b.total}/{b.wickets} · {b.overs} ov
      </h3>
      <small>Batting and bowling figures</small>
      <table>
        <thead>
          <tr>
            {["Batting", "R", "B", "4s", "6s", "SR"].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bats.map((x) => (
            <tr key={x.id}>
              <td>
                {player(x.id)}
                {!x.out && " *"}
              </td>
              <td>{x.runs}</td>
              <td>{x.balls}</td>
              <td>{x.fours}</td>
              <td>{x.sixes}</td>
              <td>{x.balls ? ((100 * x.runs) / x.balls).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>Extras {extras} · * Not out</small>
      <table>
        <thead>
          <tr>
            {["Bowling", "O", "R", "W", "Econ"].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...grouped.values()].map((x) => (
            <tr key={x.name}>
              <td>{x.name}</td>
              <td>{Math.floor(x.balls / 6) + "." + x.balls % 6}</td>
              <td>{x.runs}</td>
              <td>{x.wickets}</td>
              <td>{x.balls ? ((6 * x.runs) / x.balls).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Runs by over</h3>
      {overs.map((x) => (
        <div className="bar" key={x.number}>
          Ov {x.number}
          <div style={{ width: (100 * x.runs) / max + "%" }} />
          {x.runs}
        </div>
      ))}
    </div>
  );
}
