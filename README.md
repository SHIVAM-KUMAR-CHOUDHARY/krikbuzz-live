# KrikBuzz Live

[Live app](https://krikbuzz-live-production-1f202f52.up.railway.app) · [GitHub repository](https://github.com/SHIVAM-KUMAR-CHOUDHARY/krikbuzz-live) · [Architecture](./ARCHITECTURE.md)

A 20-over, two-innings cricket simulator built with MongoDB, Express, React and Node 24. Open two screens and press **Test reconnect** on one. After eight seconds, compare the delivery IDs. A wide changes the score but leaves the legal ball count unchanged.

## Reviewer guide and test logins

1. Open the live app in a private window. Watch the score, open Scorecard and note the most recent delivery number.
2. Choose **Sign up**, enter the name Fan One, use a unique address such as fan-one-48219@example.com and choose a new 8–128 character test password. Sign out and use **Login** with those same details. No shared account is required.
3. Register Fan Two in another browser profile with a different email. Send a friendly message, predict the next over and check Ranks once it finishes. Ask "Who is the top scorer?" and compare with the scorecard.
4. Fan accounts cannot simulate deliveries. For admin testing use a separate local database and follow step 6 below. Production credentials are private.

## Feature status

| Area | Implementation and limits |
|---|---|
| Accounts | Server checks bearer sessions and fan/admin roles. |
| Match | Continuous T20 simulation under ID `demo`, ten teams, saved toss, scorecard, results and fixtures. |
| Realtime | Sequenced WebSocket delivery, ordered replay and a 50-client probe. Latency depends on deployment. |
| Predictions | One choice per fan per over. Lock on the first delivery. Exact earns 10 and adjacent earns 3. |
| Chat | Five messages per ten seconds per user. Blocked text returns 422 and suspended accounts receive 403 on subsequent requests. |
| AI | Gemini-assisted phrase selection, local fallback, moderation and questions grounded in stored deliveries. Cached wording can repeat. |
| Client | Mobile navigation, desktop dashboard, dark theme, offline snapshot and voice input where supported. |
| Future work | Redis fan-out, push notifications and AI innings summaries. |

## Simulator timing

The default targets one ball every 2.4 seconds across innings and match boundaries. Keep `MATCH_BREAKS` unset or set it to `continuous` on the public demo. For longer celebrations and intervals, set `MATCH_BREAKS=long` locally and restart. That mode pauses for 60 seconds between innings and 120 seconds between matches and exceeds the competition's three-second limit.

## Run locally on Windows
1. Install [Node 24 LTS](https://nodejs.org/en/download), [Git for Windows](https://git-scm.com/download/win) and optionally [VS Code](https://code.visualstudio.com/). Reopen PowerShell. Confirm node -v, npm.cmd -v and git --version.
2. If MongoDB is installed, check Get-Service MongoDB. If stopped, run Start-Service MongoDB in administrator PowerShell. Otherwise install [MongoDB Community](https://www.mongodb.com/try/download/community) as a Windows service. Compass is an optional viewer. For [Atlas](https://www.mongodb.com/atlas), instead create a free cluster, create a database user, allow your current IP and paste the driver connection URI with database name krikbuzz into .env. Keep passwords URL-encoded in the URI.
3. Open the extracted folder containing package.json. Run the following once. If .env already exists, keep it.

~~~powershell
Copy-Item .env.example .env
npm.cmd ci
npm.cmd test
npm.cmd start
~~~

4. Open http://localhost:3000 and register a test account. In a second terminal in this folder run the checks below. The smoke test creates a new local fan and may add a prediction. Use a development database. Do not point the local server at production while the hosted simulator is running.

~~~powershell
Invoke-RestMethod http://localhost:3000/api/health
node smoke.js
npm.cmd run probe
~~~

5. Set GEMINI_API_KEY in .env using [Google AI Studio](https://aistudio.google.com/api-keys), remove LOCAL_CHAT=1 and restart. This opt-in local flag permits keyword-only moderation without a key. Never deploy it. If the model is unavailable, set GEMINI_MODEL to an available Gemini model supporting structured output. Test new deliveries after enabling the key. Test friendly chat, a hostile message, a top scorer question and a forecast. Check server logs and provider usage. Never paste secrets in issues or screenshots. Text sent for moderation or classification goes to the AI provider. Use synthetic test data.
6. To test admin access, register a separate account. In Compass edit only that account's role field in users to admin using your own database credentials. Sign in again. The server reads the role for each request. Never build an unrestricted promotion endpoint.

## Deployment and architecture

[Open the live demo](https://krikbuzz-live-production-1f202f52.up.railway.app) · [Health check](https://krikbuzz-live-production-1f202f52.up.railway.app/api/health)

On phones and desktops use **Login** or **Sign up** in the header. After login use **Account** to sign out. Open **Menu** in the bottom bar for the feed, scorecard, results, fixtures, chat, questions, rankings, predictions and reconnect test. Use **Predict** for quick access. On desktop, predictions stay beside the match.

~~~mermaid
flowchart LR
  UI[React client] -->|HTTP requests| API[Express]
  API -->|sessions, chat and picks| DB[(MongoDB)]
  API -->|predictions| Q[Ordered queue]
  T[Simulator] --> Q
  Q -->|commit ball| DB
  Q -->|after commit| WS[WebSocket hub]
  WS -->|replay and live updates| UI
  API -->|moderation and questions| AI[Gemini]
  Q -->|async commentary| AI
~~~

Use one Node 24 instance with the root Dockerfile and a persistent database. Configure MONGODB_URI, NODE_ENV=production and GEMINI_API_KEY as service variables. Omit LOCAL_CHAT. Use the provided PORT and /api/health. Keep secrets out of Git. Check free space and trial credits before demos. At 2.4 seconds per ball the database can grow by about 36,000 records a day. Monitor index build space.

The optional TRUST_PROXY_HOPS=1 setting is for a verified single reverse proxy that supplies the client address on every route. Keep it unset if direct access or different paths are possible. With no proxy trust, visitors behind a proxy may share the authentication rate limit.

## Chat policy

Rejected messages stay private. Two warnings precede a 30-minute posting suspension on the third blocked message in a rolling 24 hours. The account keeps the timestamps in MongoDB. The suspension resets the warning count. Reading chat, watching, asking and predicting remain available. Throttling, failed moderation requests and invalid inputs do not add strikes. Local spelling checks and model decisions can make mistakes. Older messages matching the local filter are hidden from recent history without modifying the stored records.

Run `node check-chat.js` and `node check-predictions.js` with MongoDB on localhost. Each starts an isolated test server with a temporary database and removes only its own test database.

## AI usage log

- Development — ChatGPT helped draft and revise code for replay, scorecards, moderation, responsive layouts, simulation timing, documentation and automated tests.
- Runtime — Gemini selects approved commentary phrases, classifies questions and screens chat. The app computes factual values from deliveries. The commentary budget is per process and shared wording reduces API calls. Each ball gets a line without waiting for a fresh Gemini response.
- Verification — Use the unit tests, chat and prediction integration checks, smoke test and WebSocket probe described in this guide. Live provider behaviour requires a configured key.

## Credits

KrikBuzz Live is a simulated cricket project by Shivam Kumar Choudhary. ChatGPT assisted with implementation, testing and documentation. Google Gemini supports classification and commentary selection. Teams, players and scores are fictional.

## Code tour
- game.js applies one outcome to the previous state. Overs use quotient and remainder, run rate uses six times runs divided by legal deliveries. Outcomes Wd and Nb add one extra only. W is a wicket with no runs. Player names are simulated shirt numbers. The simulated toss determines who bats first. The chase ends at target. No real cricket data is required.
- server.js serves the React build, MongoDB collections, bearer sessions, HTTP routes, WebSocket hub and simulator. Sessions expire after 24 hours. Sign-out deletes the current hashed session from MongoDB, leaving other devices signed in. Public reads include matches, balls, leaderboard and chat. Writes and Ask require a fan or admin. Simulate requires admin.
- client.jsx stores the latest 25 balls for offline display. On first visit it requests a recent window. On reconnect it requests every missed delivery from the last sequence. The screen retains the latest 25 and the scorecard fetches the round if a gap remains. The service worker caches the app shell. Voice input is optional on supported browsers with microphone permission. Review the transcript before sending.
- Gemini selects the first approved phrase for each outcome. The server rotates three approved phrases per outcome and adds the stored score and match context. Concurrent deliveries share the same pending request. A warm cache needs no more calls for these outcomes until restart. This is assisted template selection, not new model prose per ball.
- Scoring and live broadcasts continue while commentary runs. Unavailable choices use a local “Match update” line. After a failed choice, new commentary requests pause for a minute. Cached phrases still work. Production chat requires a valid moderation decision. Provider warnings omit prompts and keys.
- game.test.js, smoke.js and probe.js cover separate layers. The GitHub workflow runs the unit tests and build only.

## API examples
The demo is the only match. Use application/json and Authorization Bearer followed by the token for protected calls.

| Method and path | Input or result |
|---|---|
| GET /api/health | {"status":"ok"} |
| POST /api/auth/signup | {"email":"fan@example.org","password":"replace-me","name":"Fan"} → token and user |
| POST /api/auth/login | email and password → token and user |
| POST /api/auth/logout | Bearer token → current session revoked. Reusing that token returns 401 |
| GET /api/matches | matches array under matches, including last delivery |
| GET /api/matches/demo/balls?since=45 | balls with seq greater than 45, in order |
| WS /ws?matchId=demo&since=45 | ball, line, board and chat events. Only ball advances the cursor |
| POST /api/matches/demo/predictions | {"innings":1,"over":2,"bucket":"6-10"} |
| GET /api/matches/demo/leaderboard | leaderboard ordered by cumulative points |
| GET /api/matches/demo/chat/status | Bearer token → private warning count and remaining suspension in ms |
| POST /api/matches/demo/chat | {"text":"Great shot!"} |
| POST /api/matches/demo/ask | {"question":"Who is the top scorer?"} → answer and seq |
| POST /api/matches/demo/simulate | admin triggers one delivery |

Prediction windows use one-based innings and over numbers. At the first delivery, including an extra, the current over locks. During an over predict the next over in that innings. At an innings boundary the first over opens briefly. The key includes the round so future games can reuse over numbers. A shortened final over is scored when the innings ends. Adjacent buckets earn three points in either direction. Unplayed overs earn nothing.

## Limitations to verify
Single process only. Large HTTP history reads are unpaginated. Chat throttling resets on restart. A prolonged database outage needs restart/recovery testing. Delivery timing depends on the host, database and network. Commentary can repeat. Test real moderation and unsupported questions before claiming AI completion. Offline display needs a previous online visit. Browser voice availability varies. No Redis, background push or innings summary is included.

## Match dashboard

- GET /api/matches/demo/round returns the current round up to the last committed sequence. The scorecard merges it with the live feed by sequence. Demo names map to numbered batters. Five fictional bowlers rotate for up to four overs each. The demo records a single extra for each wide or no-ball.
- The second innings estimate uses the simulator's weighted outcomes. It counts paths that reach the target before 120 legal balls or ten wickets. It excludes ties and represents this simulation only.
- Ask keeps the last eight replies with their delivery numbers in the current browser tab until sign-out. Voice recognition requires browser support and permission. Review the transcript before sending.
- The theme and recent feed survive reloads. Open Scorecard online first. After the service worker activates, disconnect and reload the home page. Open Scorecard to see the saved round. Browser storage must be enabled.

### Fixtures and history

Upcoming lists the next ten simulated T20 matches in order. A new round starts after both innings finish. Ten city teams play all 45 pairings and then repeat the pairings. The server simulates a toss and a choice of batting or fielding when the first delivery is generated. The toss determines the batting order and is stored with the deliveries. Names and squads are fictional. No external live scores or fixed start times are used.

The server records the batting order with each delivery. Older deliveries remain in storage. An incompatible five-over round is retired on upgrade. History shows up to ten completed matches, using GET /api/matches/demo/history. Open a result for both innings.

## T20 and commentary controls

New rounds allow 120 legal balls per innings. A successful chase or ten wickets ends the innings early. Wides and no-balls add one run and do not consume a ball. The simplified simulation omits free hits and other advanced rules. When the server encounters a five-over match or a missing toss, it starts the next T20 with a new toss and continues the delivery sequence. Previous deliveries and settled points remain stored. Unfinished matches are excluded from results and their pending picks remain unscored. A valid T20 resumes with its saved toss. Each new delivery records the limit so results keep their original format. T20 uses more dot balls and singles and fewer wickets per delivery than the older simulation.

The phone layout includes a bottom bar and the full sidebar under Menu. A red LIVE badge marks active play. Result, innings break and offline states have separate labels. The illustrated umpire signals live boundaries, wickets, wides and no-balls. The app skips signals during initial loading and replay. Reduced motion uses a still illustration.

Set GEMINI_COMMENTARY_LIMIT on the Node service or in the local .env file and restart. The default is nine automatic attempts per process, including failures. Set it to 0 for local commentary only. Each restart or additional replica gets its own allowance. Live scoring, estimates and the umpire run without Gemini. This limit excludes moderation, Ask and manual provider checks. Production chat requires a valid moderation decision. Removing the key prevents production chat from being approved. Usage outside this project can also affect the provider quota if it shares the same Google project.
