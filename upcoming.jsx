import React from "react";
import { clubs, upcoming } from "./fixtures.js";

export function Badge({ team }) {
  const [code, color] = clubs[team];
  return (
    <span className="crest" style={{ background: color, color: "white" }}>
      {code}
    </span>
  );
}
export function Upcoming({ last, live }) {
  if (!last) return <p>Waiting for the schedule…</p>;
  return (
    <div className="results">
      <h2>Upcoming matches</h2>
      <small>
        {live ? "Next 10 rounds" : "Schedule from saved score"} · T5 demo ·
        First team bats first
      </small>
      <p>Each match starts when the previous round finishes.</p>
      <ol className="schedule">
        {upcoming(last.round).map(({ round, teams: [a, b] }, i) => (
          <li key={round}>
            <div className="row">
              <small>Round {round}</small>
              {!i && <strong>Up next</strong>}
            </div>
            <div className="pair">
              <div>
                <Badge team={a} />
                {a}
              </div>
              <small>vs</small>
              <div>
                {b}
                <Badge team={b} />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
