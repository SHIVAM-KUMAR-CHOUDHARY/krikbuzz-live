import { Badge, Upcoming } from "./upcoming";
import { clubs, teamsFor, fixture } from "./fixtures.js";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { predictionTarget, buckets } from "./game";
import { History } from "./history";
import { Scorecard } from "./scorecard";
import { player, chase } from "./stats";
const feedLimit = 25;
const base = "/api/matches/demo";
let token = sessionStorage.token;
async function api(path, data) {
  const r = await fetch(
    path,
    data
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          body: JSON.stringify(data),
        }
      : {},
  );
  const json = await r.json();
  if (r.status === 401 && token && !path.startsWith("/api/auth/")) {
    for (const k of ["token", "fan", "answers", "pick"])
      sessionStorage.removeItem(k);
    sessionStorage.expired = "1";
    location.reload();
  }
  if (!r.ok) throw Error(json.error || "Request failed");
  return json;
}
function App() {
  const [leaving, setLeaving] = useState(false);
  async function signOut() {
    setLeaving(true);
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        signal: AbortSignal.timeout(8000),
      });
      // An expired or previously revoked token is already unusable.
      if (!response.ok && response.status !== 401) throw Error("Logout failed");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("fan");
      sessionStorage.removeItem("answers");
      sessionStorage.removeItem("pick");
      location.reload();
    } catch {
      say("Could not confirm sign-out. Check your connection and retry.");
      setLeaving(false);
    }
  }
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const [listening, hearing] = useState(false);
  const [dark, theme] = useState(localStorage.theme === "night");
  const [answers, record] = useState(
    JSON.parse(sessionStorage.answers || "[]"),
  );
  const [pick, savePick] = useState(JSON.parse(sessionStorage.pick || "null"));
  useEffect(() => {
    document.body.dataset.theme = dark ? "night" : "day";
    localStorage.theme = document.body.dataset.theme;
  }, [dark]);
  function listen() {
    const field = document.querySelector("[name=question]");
    try {
      const mic = new Speech();
      mic.lang = "en-IN";
      mic.onresult = (e) => {
        if (!field?.isConnected) return;
        field.value = e.results[0][0].transcript;
        say("Review the question, then press Send.");
      };
      mic.onerror = (e) => {
        hearing(false);
        say(
          {
            "not-allowed": "Allow microphone access in site settings.",
            "audio-capture": "Check your microphone input.",
            network: "Speech service unreachable.",
            "no-speech": "No speech detected.",
          }[e.error] || "Voice unavailable. Please type your question.",
        );
      };
      mic.onend = () => hearing(false);
      mic.start();
      hearing(true);
    } catch {
      hearing(false);
      say("Unable to start voice input. Please type instead.");
    }
  }
  const [feed, setFeed] = useState(JSON.parse(localStorage.feed || "[]"));
  const [state, status] = useState("Connecting"),
    [paused, pause] = useState(false);
  const [board, setBoard] = useState([]),
    [chat, setChat] = useState([]),
    [tab, select] = useState("Feed");
  const [name, user] = useState(sessionStorage.fan),
    [signup, mode] = useState(false),
    [notice, say] = useState(
      sessionStorage.expired ? "Session expired. Please sign in again." : "",
    );
  useEffect(() => {
    sessionStorage.removeItem("expired");
  }, []);
  useEffect(() => {
    if (!notice || notice === "Sending…") return;
    const t = setTimeout(() => say(""), 5200);
    return () => clearTimeout(t);
  }, [notice]);
  const b = feed.at(-1);
  useEffect(() => {
    if (paused) {
      status("Paused · reconnecting in 8s");
      const t = setTimeout(() => pause(false), 8000);
      return () => clearTimeout(t);
    }
    let seq = b?.seq || 0,
      socket,
      stopped = false,
      timer,
      expected = 0,
      count = 0,
      watch;
    function retry() {
      status("Offline · saved score");
      timer = setTimeout(connect, 1800);
    }
    async function connect() {
      try {
        const { matches } = await api("/api/matches");
        if (stopped) return;
        expected = matches[0].last.seq;
        // Only a short gap needs a full replay. Keep the saved score visible
        // until the latest window has arrived, then render it in one update.
        const gap = expected - seq;
        const reset = !seq || gap < 0 || gap > feedLimit;
        count = reset ? 0 : gap;
        let pending = reset ? [] : null;
        if (reset) seq = Math.max(0, expected - feedLimit);
        socket = new WebSocket(
          (location.protocol === "https:" ? "wss://" : "ws://") +
            location.host +
            "/ws?matchId=demo&since=" +
            seq,
        );
        socket.onopen = () => {
          watch = setTimeout(() => socket.close(), 9500);
          status(seq < expected ? "Catching up" : "Live");
          api(base + "/leaderboard")
            .then((x) => setBoard(x.leaderboard))
            .catch(() => say("Leaderboard unavailable"));
          api(base + "/chat")
            .then((x) =>
              setChat((old) =>
                Array.from(
                  new Map(
                    [...x.messages, ...old].map((m) => [m._id, m]),
                  ).values(),
                ).slice(-30),
              ),
            )
            .catch(() => say("Chat unavailable"));
        };
        socket.onclose = () => {
          if (pending) seq = 0;
          clearTimeout(watch);
          if (!stopped) retry();
        };
        socket.onmessage = (e) => {
          if (stopped) return;
          const x = JSON.parse(e.data);
          if (x.type === "ball") {
            if (x.seq <= seq) return;
            if (x.seq !== seq + 1) return socket.close();
            seq = x.seq;
            clearTimeout(watch);
            watch = setTimeout(() => socket.close(), 9500);
            if (seq >= expected)
              status(count ? "Live · recovered " + count : "Live");
            if (pending) {
              pending.push(x);
              if (seq === expected) {
                setFeed(pending);
                pending = null;
              }
            } else setFeed((old) => [...old, x].slice(-feedLimit));
          }
          if (x.type === "line" && pending) {
            const ball = pending.find((y) => y.seq === x.seq);
            if (ball) ball.line = x.line;
            return;
          }
          if (x.type === "line")
            setFeed((old) =>
              old.map((y) => (y.seq === x.seq ? { ...y, line: x.line } : y)),
            );
          if (x.type === "board") setBoard(x.leaderboard);
          if (x.type === "chat")
            setChat((old) =>
              [...old.filter((m) => m._id !== x._id), x].slice(-30),
            );
        };
      } catch {
        if (!stopped) retry();
      }
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(watch);
      socket?.close();
    };
  }, [paused]);
  useEffect(() => {
    if (feed.length) localStorage.feed = JSON.stringify(feed);
  }, [feed]);
  async function act(path, data) {
    say("Sending…");
    try {
      const r = await api(path, data);
      if (r.token) {
        sessionStorage.token = token = r.token;
        user((sessionStorage.fan = r.user.name));
      }
      if (r.answer) {
        record((old) => {
          const next = [
            { question: data.question, answer: player(r.answer), seq: r.seq },
            ...old,
          ].slice(0, 8);
          sessionStorage.answers = JSON.stringify(next);
          return next;
        });
        say("");
        return true;
      }
      if (r.bucket) {
        const saved = { ...data, bucket: r.bucket };
        sessionStorage.pick = JSON.stringify(saved);
        savePick(saved);
      }
      say(r.bucket ? "Saved " + r.bucket + " for over " + r.over : "");
      return true;
    } catch (e) {
      say(e.message);
      return false;
    }
  }
  const n = predictionTarget(b);
  const sides = teamsFor(b);
  const predictionTeam = (n.round === b?.round ? sides : fixture(n.round))[n.innings-1];
  const saved =
    pick &&
    pick.round === n.round &&
    pick.innings === n.innings &&
    pick.over === n.over
      ? pick.bucket
      : "";
  const current = feed.filter(
    (x) => x.round === b.round && x.innings === b.innings && x.over === b.over,
  );
  return (
    <main>
      <header>
        <strong className="brand">
          Krikbuzz <i>LIVE</i>
        </strong>
        <button className="theme" onClick={() => theme(!dark)}>
          {dark ? "Light" : "Dark"}
        </button>
        <button disabled={paused} onClick={() => pause(true)}>
          Test reconnect
        </button>
      </header>
      <section className="hero">
        <div className="row">
          <small>T5 DEMO &nbsp; / &nbsp; {b ? sides.map(t=>clubs[t][0]).join(" vs ") : "Match centre"}</small>
          <small role="status">● {state}</small>
        </div>
        {b ? (
          <>
            <h2>
              <Badge team={b.team}/>{" "}
              {b.team} <small>· Innings {b.innings} / 2</small>
            </h2>
            <div className="row">
              <b aria-live="polite">
                {b.total}/{b.wickets}
              </b>
              <div>
                {b.overs} / 5 overs
                <br />
                Run rate {b.rate}
              </div>
            </div>
            <p>
              {b.end
                ? b.target
                  ? b.total >= b.target
                    ? sides[1] + " win"
                    : b.total === b.target - 1
                      ? "Tie"
                      : sides[0] + " win"
                  : "Innings complete"
                : b.target
                  ? "Need " +
                    (b.target - b.total) +
                    " from " +
                    (30 - b.balls) +
                    (b.balls === 29 ? " ball" : " balls")
                  : "Batting first"}{" "}
              · Round {b.round}
            </p>
            {b.target && !b.end && (
              <div className="chance">
                {b.team} win estimate ·{" "}
                {(
                  100 * chase(b.target - b.total, 30 - b.balls, 10 - b.wickets)
                ).toFixed(1)}
                % · Demo model
              </div>
            )}
            <div className="strip">
              {current.map((x) => (
                <span key={x.seq} className={"v" + x.outcome}>
                  {x.outcome}
                </span>
              ))}
              <small>
                {b.overRuns} {b.overRuns === 1 ? "run" : "runs"}
              </small>
            </div>
          </>
        ) : (
          "Waiting for the first ball…"
        )}
      </section>
      <div className="grid">
        <div>
          <nav>
            {["Feed", "Scorecard", "History", "Upcoming", "Chat", "Ask", "Ranks"].map((t) => (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => {
                  select(t);
                  say("");
                }}
              >
                {t}
              </button>
            ))}
          </nav>
          {tab === "Upcoming" && <Upcoming last={b} live={state.startsWith("Live")} />}
          {tab === "History" && <History last={b} />}
          {tab === "Scorecard" && b && <Scorecard key={b.round} feed={feed} />}
          {tab === "Feed" &&
            feed
              .slice()
              .reverse()
              .slice(0, 12)
              .map((x) => (
                <article key={x.seq}>
                  <small>
                    #{x.seq}
                    <br />
                    {x.overs} ov
                  </small>
                  <span className={"v" + x.outcome}>{x.outcome}</span>
                  <div>
                    {player(x.batter)}
                    <br />
                    <small>
                      {x.line || x.team + " " + x.total + "/" + x.wickets}
                    </small>
                  </div>
                </article>
              ))}
          {tab === "Ranks" &&
            (board.length ? (
              board.map((x, i) => (
                <article key={x._id}>
                  {i + 1}. {x.name} · {x.points} pts
                </article>
              ))
            ) : (
              <p>Scores appear after a predicted over ends.</p>
            ))}
          {["Chat", "Ask"].includes(tab) && (
            <form
              key={tab}
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.target;
                const data = Object.fromEntries(new FormData(f));
                if (await act(base + "/" + tab.toLowerCase(), data)) f.reset();
              }}
            >
              <label>
                {tab === "Chat" ? "Join fan chat" : "Ask the match"}
                <input
                  required
                  key={tab}
                  name={tab === "Ask" ? "question" : "text"}
                  placeholder={
                    tab === "Ask" ? "Who is the top scorer?" : "Your message"
                  }
                />
              </label>
              <button disabled={!name}>Send</button>{" "}
              {tab === "Ask" && Speech && (
                <button type="button" disabled={listening} onClick={listen}>
                  {listening ? "Listening…" : "Use microphone"}
                </button>
              )}
            </form>
          )}
          {tab === "Ask" && (
            <div aria-live="polite">
              {answers.length ? (
                answers.map((x, i) => (
                  <article key={i}>
                    <div>
                      <strong>{x.question}</strong>
                      <p>{x.answer}</p>
                      <small>Through #{x.seq}</small>
                    </div>
                  </article>
                ))
              ) : (
                <p>Ask about the score, wickets, run rate or top scorer.</p>
              )}
            </div>
          )}
          {tab === "Chat" &&
            (chat.length ? (
              chat
                .slice()
                .reverse()
                .map((m) => (
                  <article key={m._id}>
                    <strong>{m.name}</strong>
                    {m.text}
                  </article>
                ))
            ) : (
              <p>Start the conversation.</p>
            ))}
        </div>
        <aside>
          <section className="predict">
            <small>PREDICT / {predictionTeam} · INNINGS {n.innings}</small>
            {n.over <= 5 ? (
              <>
                <h3>Runs in over {n.over}?</h3>
                <div className="row">
                  {buckets.map((bucket) => (
                    <button
                      key={bucket}
                      aria-pressed={saved === bucket}
                      disabled={!!saved || !name || !state.startsWith("Live")}
                      onClick={() =>
                        act(base + "/predictions", { ...n, bucket })
                      }
                    >
                      {bucket}
                    </button>
                  ))}
                </div>
                <p>
                  {saved
                    ? "Saved · " + saved + " runs"
                    : !name
                      ? "Sign in to predict"
                      : "Choose before the first delivery"}
                </p>
                <small>Exact +10 · Adjacent +3</small>
              </>
            ) : (
              <p>Final over in progress</p>
            )}
          </section>
          {name ? (
            <button disabled={leaving} onClick={signOut}>
              {name} · {leaving ? "Signing out…" : "Sign out"}
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  "/api/auth/" + (signup ? "signup" : "login"),
                  Object.fromEntries(new FormData(e.target)),
                );
              }}
            >
              <h3>{signup ? "Create fan account" : "Sign in to play"}</h3>
              {signup && (
                <input
                  aria-label="Name"
                  name="name"
                  placeholder="Name"
                  required
                />
              )}
              <input
                type="email"
                aria-label="Email"
                name="email"
                placeholder="Email"
                required
              />
              <input
                type="password"
                aria-label="Password"
                name="password"
                placeholder="Password · 8+ characters"
                minLength="8"
                required
              />
              <button>{signup ? "Register" : "Sign in"}</button>{" "}
              <button type="button" onClick={() => mode(!signup)}>
                {signup ? "Back" : "Sign up"}
              </button>
            </form>
          )}
        </aside>
      </div>
      {notice && (
        <button className="toast" role="status" onClick={() => say("")}>
          {notice} ×
        </button>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
