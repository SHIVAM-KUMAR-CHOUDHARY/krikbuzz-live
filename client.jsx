import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { next, buckets } from "./game";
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
      location.reload();
    } catch {
      say("Could not confirm sign-out. Check your connection and retry.");
      setLeaving(false);
    }
  }
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listen() {
    const mic = new Speech();
    mic.lang = "en-IN";
    mic.onresult = (e) => {
      document.querySelector("[name=question]").value =
        e.results[0][0].transcript;
      say("Review the question, then press Send.");
    };
    mic.onerror = () => say("Voice unavailable. Please type your question.");
    mic.start();
  }
  const [feed, setFeed] = useState(JSON.parse(localStorage.feed || "[]"));
  const [state, status] = useState("Connecting"),
    [paused, pause] = useState(false);
  const [board, setBoard] = useState([]),
    [chat, setChat] = useState([]),
    [tab, select] = useState("Feed");
  const [name, user] = useState(sessionStorage.fan),
    [signup, mode] = useState(false),
    [notice, say] = useState("");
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
            const ball = pending.find(y => y.seq === x.seq);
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
      say(
        r.answer
          ? r.answer + " · through #" + r.seq
          : r.bucket
            ? "Saved " + r.bucket + " for over " + r.over
            : "",
      );
      return true;
    } catch (e) {
      say(e.message);
      return false;
    }
  }
  const n = next(b);
  if (b && !b.end && !b.complete) n.over++;
  const current = feed.filter(
    (x) => x.round === b.round && x.innings === b.innings && x.over === b.over,
  );
  return (
    <main>
      <header>
        <strong>
          Krikbuzz <i>LIVE</i>
        </strong>
        <button disabled={paused} onClick={() => pause(true)}>
          Test reconnect
        </button>
      </header>
      <section className="hero">
        <div className="row">
          <small>DEMO / KOL vs MUM</small>
          <small role="status">● {state}</small>
        </div>
        {b ? (
          <>
            <h2>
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
                    ? "Mumbai win"
                    : b.total === b.target - 1
                      ? "Tie"
                      : "Kolkata win"
                  : "Innings complete"
                : b.target
                  ? "Need " +
                    (b.target - b.total) +
                    " from " +
                    (30 - b.balls) +
                    " balls"
                  : "Batting first"}{" "}
              · Round {b.round}
            </p>
            <div className="strip">
              {current.map((x) => (
                <span key={x.seq} className={"v" + x.outcome}>
                  {x.outcome}
                </span>
              ))}
              <small>{b.overRuns} runs</small>
            </div>
          </>
        ) : (
          "Waiting for the first ball…"
        )}
      </section>
      <div className="grid">
        <div>
          <nav>
            {["Feed", "Chat", "Ask", "Ranks"].map((t) => (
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
                    {x.batter}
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
                <button type="button" onClick={listen}>
                  Use microphone
                </button>
              )}
            </form>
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
          <section>
            <small>PREDICT / INNINGS {n.innings}</small>
            {n.over <= 5 ? (
              <>
                <h3>Runs in over {n.over}?</h3>
                <div className="row">
                  {buckets.map((bucket) => (
                    <button
                      key={bucket}
                      disabled={!name || !state.startsWith("Live")}
                      onClick={() =>
                        act(base + "/predictions", { ...n, bucket })
                      }
                    >
                      {bucket}
                    </button>
                  ))}
                </div>
                <p>Exact +10 · Adjacent +3</p>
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
