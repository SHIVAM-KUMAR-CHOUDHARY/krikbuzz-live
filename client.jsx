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
      : path.endsWith("/chat/status") ? { headers: { Authorization: "Bearer " + token }, cache: "no-store" } : {},
  );
  const json = await r.json();
  if (r.status === 401 && token && !path.startsWith("/api/auth/")) {
    for (const k of ["token", "fan", "answers", "pick"])
      sessionStorage.removeItem(k);
    sessionStorage.expired = "1";
    location.reload();
  }
  if (!r.ok) throw Object.assign(Error(json.error || "Request failed"), { policy: json.policy });
  return json;
}
const icons = {
  Feed: "M2 12h5l3-8 4 16 3-8h5",
  Scorecard: "M3 4h18v16H3zM3 10h18M10 10v10",
  History: "M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v6l4 2",
  Upcoming: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 15h3",
  Chat: "M3 4h18v13H9l-6 4zM8 9h8M8 13h4",
  Ask: "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z",
  Ranks: "M3 20V10h6v10M9 20V4h6v16M15 20v-6h6v6M2 20h20",
  Play: "M6 3l14 9-14 9z",
};

function App() {
  const accountPanel = React.useRef(null);
  const [accountError, reportError] = useState("");
  function openAccount(create) {
    mode(create);
    reportError("");
    accountPanel.current.showModal();
  }
  const drawer = React.useRef(null);
  const [expanded, setExpanded] = useState(false);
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
      (accountPanel.current.open ? reportError : say)("Could not confirm sign-out. Check your connection and retry.");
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
  const [policy, setPolicy] = useState(null);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const [seconds, setSeconds] = useState(0);
  function showPolicy(value) {
    setSeconds(Math.ceil(value.remaining / 1000));
    setPolicy({ ...value, end: Date.now() + value.remaining });
  }
  useEffect(() => {
    if (!name || tab !== "Chat" || sending) return;
    let active = true;
    api(base + "/chat/status").then(value => {
      if (active) showPolicy(value);
    }).catch(() => {});
    return () => { active = false; };
  }, [name, tab, sending]);
  useEffect(() => {
    if (!policy?.remaining) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((policy.end - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setPolicy(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [policy]);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 781px)");
    const resize = () => { if (desktop.matches) { drawer.current?.close(); accountPanel.current?.close(); select(t => t === "Play" ? "Feed" : t); } };
    desktop.addEventListener("change", resize);
    return () => desktop.removeEventListener("change", resize);
  }, []);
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
        accountPanel.current.close();
        mode(false);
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
      if (accountPanel.current.open && path.startsWith("/api/auth/")) {
        reportError(e.message);
        say("");
      } else if (path === base + "/chat") {
        say("");
        if (e.policy) showPolicy(e.policy);
        setChatError(e.policy ? "" : e.message);
      } else say(e.message);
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
  const account = name ? (
            <button disabled={leaving} onClick={signOut}>
              {name} · {leaving ? "Signing out…" : "Sign out"}
            </button>
          ) : (
            <form key={String(signup)}
              onSubmit={(e) => {
                e.preventDefault();
                reportError("");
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
                  autoComplete="name" placeholder="Name"
                  required
                />
              )}
              <input
                type="email"
                aria-label="Email"
                name="email"
                autoComplete="email" placeholder="Email"
                required
              />
              <input
                type="password"
                aria-label="Password"
                name="password"
                placeholder="Password · 8+ characters"
                autoComplete={signup ? "new-password" : "current-password"} minLength="8"
                required
              />
              <button>{signup ? "Register" : "Sign in"}</button>{" "}
              <button type="button" onClick={() => { mode(!signup); reportError(""); }}>
                {signup ? "Sign in" : "Sign up"}
              </button>
            </form>
          );
  const navigation = (
          <nav aria-label="Match sections">
            {Object.keys(icons).map((t) => (
              <button
                key={t}
                className={t === "Play" ? "mobileOnly" : ""}
                aria-pressed={tab === t}
                onClick={() => {
                  drawer.current?.close();
                  select(t);
                  say("");
                }}
              >
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={icons[t]} /></svg>
                {t === "Play" ? "Predictions" : t}
              </button>
            ))}
          </nav>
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
        <button className="wideReconnect" disabled={paused} onClick={() => pause(true)}>
          Test reconnect
        </button>
        <button className="mobileOnly join" onClick={() => openAccount(!name)}>
          {name ? "Account" : "Sign up"}
        </button>
      </header>
      <dialog className="accountPanel" ref={accountPanel} aria-label="Fan account"
        onClick={e => { if (e.target === accountPanel.current) accountPanel.current.close(); }}>
        <div>
          <div className="row"><strong>Fan account</strong>
            <button aria-label="Close account" onClick={() => accountPanel.current.close()}>×</button>
          </div>
          {account}
          {accountError && <p role="alert">{accountError}</p>}
        </div>
      </dialog>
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
      <div className={tab === "Play" ? "grid playing" : "grid"}>
        <div>
          <div className="wideNav">{navigation}</div>
          <div className="phoneNav">
            <button aria-controls="sections" aria-expanded={expanded} onClick={() => {
              drawer.current.showModal();
              setExpanded(true);
            }}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2"><path d="M2 4h16M2 10h16M2 16h16"/></svg>
              Menu
            </button>
            <strong>{tab === "Play" ? "Predictions" : tab}</strong>
            {tab !== "Play" && <button className="shortcut" onClick={() => select("Play")}>Predict</button>}
          </div>
          <dialog id="sections" aria-label="Match menu" ref={drawer} onClose={() => setExpanded(false)}
            onClick={e => { if (e.target === drawer.current) drawer.current.close(); }}>
            <div>
              <div className="row"><strong>Match menu</strong><button onClick={() => drawer.current.close()} aria-label="Close menu">×</button></div>
              {navigation}
              <button className="drawerAction" onClick={() => { drawer.current.close(); openAccount(false); }}>{name ? "Account · " + name : "Sign in"}</button>
              <button className="drawerAction" disabled={paused} onClick={() => { drawer.current.close(); pause(true); }}>Test reconnect</button>
            </div>
          </dialog>
          {tab === "Upcoming" && <Upcoming last={b} live={state.startsWith("Live")} />}
          {tab === "History" && <History last={b} />}
          {tab === "Scorecard" && b && <Scorecard key={b.round} feed={feed} />}
          {tab === "Feed" &&
            feed
              .slice()
              .reverse()
              .slice(0, 12)
              .map((x) => (
                <article className="delivery" key={x.seq}>
                  <small>
                    <strong>{x.overs} ov</strong>
                    <br />
                    #{x.seq}
                  </small>
                  <span className={"v" + x.outcome}>{x.outcome}</span>
                  <div>
                    <strong>{player(x.batter)}</strong>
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
                if (tab === "Chat") {
                  if (seconds || sending || !name) return;
                  setSending(true);
                  setChatError("");
                  try { if (await act(base + "/chat", data)) f.reset(); }
                  finally { setSending(false); }
                } else if (await act(base + "/ask", data)) f.reset();
              }}
            >
              <label>
                {tab === "Chat" ? "Join fan chat" : "Ask the match"}
                <input
                  required
                  key={tab}
                  maxLength={tab === "Chat" ? 300 : 200}
                  disabled={tab === "Chat" && (seconds > 0 || sending)}
                  name={tab === "Ask" ? "question" : "text"}
                  placeholder={
                    tab === "Ask" ? "Who is the top scorer?" : "Your message"
                  }
                />
              </label>
              {tab === "Chat" && policy?.message && (
                <div className="warning">
                  <div role="alert">{policy.message}</div>
                  {seconds > 0 && <strong>Chat reopens in {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</strong>}
                </div>
              )}
              {tab === "Chat" && chatError && <p role="alert">{chatError}</p>}
              {!name && <button type="button" className="mobileOnly" onClick={() => openAccount(false)}>Sign in to continue</button>}{" "}
              <button disabled={!name || (tab === "Chat" && (seconds > 0 || sending))}>Send</button>{" "}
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
                  <article className="message" key={m._id}>
                    <strong>{m.name}</strong>
                    <div>{m.text}</div>
                  </article>
                ))
            ) : (
              <p>Start the conversation.</p>
            ))}
        </div>
        <aside>
          {!name && <button className="mobileOnly drawerAction" onClick={() => openAccount(false)}>Sign in to predict</button>}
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
          <div className="wideAccount">{account}</div>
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
