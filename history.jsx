import React, { useEffect, useState } from "react";
import { oversFor } from "./game.js";
import { Innings } from "./scorecard";
import { completedMatches } from "./results.js";

export function History({ last }) {
  const [matches, set] = useState(null);
  const [failed, fail] = useState(false);
  const [retry, refresh] = useState(0);
  const end = last ? last.round - Number(!(last.innings === 2 && last.end)) : 0;
  useEffect(() => {
    let active = true;
    fail(false);
    fetch("/api/matches/demo/history", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((x) => {
        if (active) set(completedMatches(x.balls));
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [end, retry]);
  return (
    <>
      {failed && (
        <p role="alert">
          Could not refresh results.{" "}
          <button onClick={() => refresh(retry + 1)}>Retry</button>
        </p>
      )}
      {matches ? (
        <Results matches={matches} />
      ) : (
        !failed && <p>Loading results…</p>
      )}
    </>
  );
}

export function Results({ matches }) {
  const [open, expand] = useState(null);
  if (!matches.length)
    return <p>The first result will appear when both innings finish.</p>;
  return (
    <div className="results">
      <h2>Match history</h2>
      <small>
        Last {matches.length} completed{" "}
        {matches.length === 1 ? "match" : "matches"}
      </small>
      <details className="wins">
      <summary>Wins by team and ties</summary>
      <div className="tally">
        {[...new Set(matches.flatMap(m => [m.first.team,m.second.team])), null].map((team) => (
          <div key={team || "ties"}>
            <small>{team ? team + " wins" : "Ties"}</small>
            <strong>{matches.filter((x) => x.winner === team).length}</strong>
          </div>
        ))}
      </div>
      </details>
      {matches.map(({ round, first, second, result, balls }) => (
        <div className="match" key={round}>
          <button
            aria-expanded={open === round}
            onClick={() => expand(open === round ? null : round)}
          >
            <div className="row">
              <small>Round {round} · T{oversFor(first)}</small>
              <small>
                {new Date(second.at).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            </div>
            {[first, second].map((b) => (
              <div key={b.innings} className="row">
                {b.team}
                <div>
                  {b.total}/{b.wickets} <small>({b.overs} ov)</small>
                </div>
              </div>
            ))}
            <div className="row verdict">
              {result}
              <small>{open === round ? "Close −" : "Scorecard +"}</small>
            </div>
          </button>
          {open === round && <>
            {first.toss && <p className="pastToss">{first.toss.winner} won the toss and decided to {first.toss.decision}.</p>}
            <Innings all={balls} />
          </>}
        </div>
      ))}
    </div>
  );
}
