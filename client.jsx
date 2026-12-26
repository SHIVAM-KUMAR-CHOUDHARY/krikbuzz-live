import { Badge, Upcoming } from "./upcoming";
import { fixture, teamsFor } from "./fixtures.js";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Umpire } from "./umpire";
import { resultFor, needsNewMatch, matchRates, oversFor, predictionLimit, predictionTarget, buckets } from "./game";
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

function Brand() {
  return <strong className="brand" aria-label="KrikBuzz">
    <img src="/icon.svg" alt="" width="38" height="38"/>
    <b>KrikBuzz</b>
  </strong>;
}

// Draw short, staggered bursts at the sides of the result, away from the text.
function Fireworks() {
  const ref = React.useRef(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = ref.current, ctx = canvas.getContext("2d");
    if (!ctx) return;
    const start = performance.now();
    let id;
    const bursts = [[.14,.42,0,"#ffd36b"],[.85,.48,.38,"#54ffea"],
      [.07,.66,1.1,"#ff7895"],[.94,.3,1.56,"#ffdc56"],
      [.18,.32,2.28,"#71ffe0"],[.82,.55,2.72,"#ffe788"],[.08,.55,3.18,"#ffd36b"]];
    function draw(now) {
      const t = (now-start)/1000, w = canvas.clientWidth, h = canvas.clientHeight;
      const scale = Math.min(devicePixelRatio || 1,2);
      if (canvas.width !== Math.round(w*scale) || canvas.height !== Math.round(h*scale)) {
        canvas.width = Math.round(w*scale);
        canvas.height = Math.round(h*scale);
      }
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.clearRect(0,0,w,h);
      if (t >= 4.9) return;
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const [x,y,delay,color] of bursts) {
        const age = t-delay;
        if (age < 0 || age > 1.65) continue;
        const size = Math.min(w*.17,h*.59);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.65;
        if (age < .32) {
          const top = h*(y+(1-y)*(1-age/.32)**2);
          ctx.globalAlpha = .9;
          ctx.beginPath(); ctx.moveTo(w*x,top); ctx.lineTo(w*x,top+10); ctx.stroke();
          continue;
        }
        const u = age-.32;
        for (let i=0;i<54;i++) {
          const angle = i*2.4+delay, radius = size*(.4+.6*((i*17)%53)/53);
          ctx.globalAlpha = Math.max(0,1-u/1.33)*(.78+.22*Math.sin(16*u+i));
          ctx.strokeStyle = i%5 ? color : "#fff8da";
          ctx.beginPath();
          for (const a of [Math.max(0,u-.055),u]) {
            const r = radius*(1-Math.exp(-3*a));
            ctx.lineTo(w*x+r*Math.cos(angle),h*y+r*Math.sin(angle)+size*.48*a*a);
          }
          ctx.stroke();
        }
      }
      id = requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} aria-hidden="true"/>;
}

function MatchResult({b, interval, isLive}) {
  const {winner, description} = resultFor(b);
  const next = fixture(b.round+1);
  const synced = isLive && interval?.seq === b.seq;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!winner || !synced || (!interval.continuous && interval.until-performance.now() < 115000)) return;
    setShow(true);
    const timer = setTimeout(() => setShow(false), 4900);
    return () => clearTimeout(timer);
  }, [synced, winner, b.seq]);
  return <div className="finalBoard">
    <div className="victory" role="status">
      {show && <Fireworks/>}
      {winner && <svg aria-hidden="true" width="36" height="36" viewBox="0 0 40 40">
        <path d="M11 9H3q0 14 12 14M29 9h8q0 14-12 14M20 23v10M13 35h14" stroke="#ffcb62" fill="none" strokeWidth="3" strokeLinecap="round"/>
        <path d="M9 5h22q0 21-11 21T9 5" fill="#ffda75"/>
        <path d="M20 8l1.9 4 4.3.5-3.1 3 .8 4.3-3.9-2-3.9 2 .8-4.3-3.1-3 4.3-.5Z" fill="#98520b"/>
      </svg>}
      <h2>{winner ? winner + " won!" : "Match tied"}</h2>
      <div>{description}</div>
    </div>
    <div className="nextFixture">
      <div><small>UP NEXT · MATCH {b.round+1}</small><strong>{next.join(" vs ")}</strong></div>
      {synced && <BreakTimer until={interval.until} nextMatch/>}
    </div>
  </div>;
}

function BreakTimer({ until, nextMatch = false }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.min(nextMatch ? 120 : 60, Math.ceil((until - now)/1000)));
  const time = Math.floor(seconds/60) + ":" + String(seconds%60).padStart(2,"0");
  return <div className="breakClock" role="timer">
    {seconds ? <>{nextMatch ? "Next match" : "Second innings"} starts in <strong>{time}</strong></> : (nextMatch ? "Next match starting…" : "Second innings starting…")}
  </div>;
}

function MatchPanel({ b, sides, signal, state, isLive, current, interval }) {
  const overs = oversFor(b);
  const {remaining, current: rate, required} = matchRates(b);
  const opponent = sides[2-b.innings];
  const chasing = b.innings === 2;
  const runs = b.target - b.total;
  const summary = !chasing
    ? (b.end ? opponent + " need " + (b.total+1) + " to win" : b.team + " batting first")
    : !b.end ? b.team + " need " + runs + (runs === 1 ? " run" : " runs") + " from " + remaining + (remaining === 1 ? " ball" : " balls")
    : "";
  const label = isLive ? (b.end ? (chasing ? "RESULT" : "INNINGS BREAK") : "LIVE") : state;
  const first = b.firstScore;
  const estimate = chasing && !b.end ? 100 * chase(runs, remaining, 10 - b.wickets, overs) : null;
  return (
    <section className="hero scoreboard" aria-label="Match scoreboard">
      <div className="row matchMeta">
        <small>{overs === 20 ? "T20" : overs + " OVERS"} · MATCH {b.round} · {chasing ? "2ND INNINGS" : "1ST INNINGS"}</small>
        <small className={label === "LIVE" ? "onAir" : "offAir"} role="status">{label}</small>
      </div>
      <div className="faceoff">
        <div className="batting">
          <div className="duel"><Badge team={b.team}/><h2>{b.team}</h2></div>
          <div className="scoreLine">
            <b aria-live="polite">{b.total}/{b.wickets}</b>
            <div><strong>{b.overs}</strong> / {overs} ov</div>
          </div>
        </div>
        <div className="official">
          {isLive && signal?.seq === b.seq
            ? <Umpire key={signal.seq} outcome={signal.outcome}/>
            : <strong aria-hidden="true">VS</strong>}
        </div>
        <div className="opposition">
          <div className="duel"><Badge team={opponent}/><h2>{opponent}</h2></div>
          <div className="opScore">{!chasing ? (b.end ? "Target " + (b.total+1) : "Yet to bat")
            : first ? <>{first.total}/{first.wickets} <small>({first.overs} ov)</small></>
            : (b.target-1) + " runs"}</div>
        </div>
      </div>
      {chasing && b.end ? <MatchResult key={b.seq} {...{b,interval,isLive}}/> : <>
      <div className="rates">
        <div><small>Current RR</small><strong>{rate}</strong></div>
        <div><small>Required RR</small><strong>{required}</strong></div>
        <div><small>{chasing ? "Target" : "Balls left"}</small><strong>{chasing ? b.target : b.end ? "—" : remaining}</strong></div>
      </div>
      <div className="situation"><strong>{summary}</strong>
        {estimate !== null && <small>{b.team} win estimate · {estimate < .05 ? "<0.1" : estimate > 99.95 ? ">99.9" : estimate.toFixed(1)}%</small>}
      </div>
      {isLive && b.end && !chasing && interval?.seq === b.seq &&
        <BreakTimer until={interval.until}/>}
      </>}
      <div className="toss">
        {b.toss ? b.toss.winner + " won the toss and decided to " + b.toss.decision + "." :
          "Toss not recorded · " + sides[0] + " batted first"}
      </div>
      <div className="strip">
        <small>Over {b.over}</small>
        {current.map(x => <span key={x.seq} className={"v"+x.outcome}>{x.outcome}</span>)}
        {!b.end && Array.from({length:Math.max(0,6-current.filter(x=>x.legal).length)},(_,i)=><em key={"dot"+i} aria-hidden="true"/>)}
        <small>{b.overRuns} {b.overRuns === 1 ? "run" : "runs"}</small>
      </div>
    </section>
  );
}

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
  const [interval, setIntervalInfo] = useState(null);
  const [signal, setSignal] = useState(null);
  useEffect(() => {
    if (!signal) return;
    const timer = setTimeout(() => setSignal(null), 2050);
    return () => clearTimeout(timer);
  }, [signal]);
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
    const resize = () => { if (desktop.matches) { drawer.current?.close(); select(t => t === "Play" ? "Feed" : t); } };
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
      watch;
    function retry() {
      status("Offline · saved score");
      timer = setTimeout(connect, 1800);
    }
    async function connect() {
      try {
        const { matches } = await api("/api/matches");
        if (stopped) return;
        const snapshot = matches[0].last;
        if (needsNewMatch(snapshot)) {
          status("Server needs T20 update");
          timer = setTimeout(connect, 5000);
          return;
        }
        expected = snapshot.seq;
        // A different server may have reused the same sequence as the cached row.
        if (seq === expected) setFeed(old => [...old.slice(0,-1), snapshot]);
        // Only a new visitor or a replaced database starts from a recent snapshot.
        // Reconnects validate every missed sequence, retaining a bounded display.
        const reset = !seq || seq > expected;
        const resumeFrom = seq;
        let pending = reset || expected - seq > feedLimit ? [] : null;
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
          if (pending) seq = resumeFrom;
          clearTimeout(watch);
          if (!stopped) retry();
        };
        socket.onmessage = (e) => {
          if (stopped) return;
          const x = JSON.parse(e.data);
          if (x.type === "interval") {
            clearTimeout(watch);
            watch = setTimeout(() => socket.close(), 9500);
            setIntervalInfo({seq:x.seq, continuous:x.continuous, until:performance.now()+x.remainingMs});
            return;
          }
          if (x.type === "ball") {
            if (x.seq <= seq) return;
            if (x.seq >= expected && needsNewMatch(x)) return socket.close();
            if (x.seq !== seq + 1) return socket.close();
            // Skip the initial snapshot and all catch-up deliveries.
            if (x.seq > expected && !document.hidden)
              setSignal([4,6,"W","Nb","Wd"].includes(x.outcome) ? x : null);
            seq = x.seq;
            clearTimeout(watch);
            watch = setTimeout(() => socket.close(), 9500);
            if (seq >= expected) status("Live");
            if (pending) {
              pending.push(x);
              if (pending.length > feedLimit) pending.shift();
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
  const isLive = state.startsWith("Live");
  const n = predictionTarget(b);
  const sides = teamsFor(b);
  const predictionTeam = n.round === b?.round ? sides[n.innings-1] : "Next match";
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
                  if (drawer.current?.open) window.scrollTo(0,0);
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
        <Brand/>
        <button className="theme" aria-label={dark ? "Light mode" : "Dark mode"} onClick={() => theme(!dark)}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {dark ? <><circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/></> : <path d="M21 14A10 10 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z"/>}
          </svg>
        </button>
        <button className="wideReconnect" disabled={paused} onClick={() => pause(true)}>
          Test reconnect
        </button>
        {name ? <button className="join" onClick={() => openAccount(false)}>Account</button> :
          <><button className="login" onClick={() => openAccount(false)}>Login</button>
          <button className="join" onClick={() => openAccount(true)}>Sign up</button></>}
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
      {state === "Server needs T20 update" ?
        <section role="alert">This server is sending an older match. Restart the updated T20 server.</section> :
        b ? <MatchPanel {...{b,sides,signal,state,isLive,current,interval}}/> :
        <section className="hero">Waiting for the first ball…</section>}
      <div className={tab === "Play" ? "grid playing" : "grid"}>
        <div>
          <div className="wideNav">{navigation}</div>
          <div className="phoneNav" aria-label="Quick links">
            {["Feed","Scorecard","Chat","Play"].map(t=>
              <button key={t} aria-pressed={tab === t} onClick={() => { select(t); say(""); window.scrollTo(0,0); }}>
                <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[t]}/></svg>
                {t === "Play" ? "Predict" : t}
              </button>)}
            <button aria-controls="sections" aria-expanded={expanded} aria-pressed={["Ranks","Ask","History","Upcoming"].includes(tab)} onClick={() => {
              drawer.current.showModal();
              setExpanded(true);
            }}>
              <svg aria-hidden="true" width="21" height="21" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2 4h16M2 10h16M2 16h16"/></svg>
              Menu
            </button>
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
          {tab === "Feed" && <div className="feedTitle"><strong>Ball by ball</strong><small>Latest first</small></div>}
          {tab === "Feed" &&
            feed
              .slice()
              .reverse()
              .slice(0, 12)
              .map((x) => (
                <article className={"delivery event"+x.outcome} key={x.seq}>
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
              {!name && <button type="button" className="loginLink" onClick={() => openAccount(false)}>Sign in to continue</button>}{" "}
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
          {!name && <button className="drawerAction" onClick={() => openAccount(false)}>Sign in to predict</button>}
          <section className="predict">
            <small>PREDICT / {predictionTeam} · INNINGS {n.innings}</small>
            {n.over <= predictionLimit(b) ? (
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

        </aside>
      </div>
      <footer>
        <Brand/>
        <div className="credits">© 2026 KrikBuzz · T20 simulation</div>
        {b && isLive && !b.end && <div className="footerScore">
          <strong>LIVE</strong> {b.team} {b.total}/{b.wickets} · {b.overs} ov
        </div>}
        <div className="footLinks">
          <button onClick={()=>{select("History"); window.scrollTo(0,0);}}>History</button>
          <button onClick={()=>{select("Upcoming"); window.scrollTo(0,0);}}>Upcoming</button>
        </div>
      </footer>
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
