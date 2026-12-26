# Krikbuzz Live
A five-over, two-innings cricket simulator built with MongoDB, Express, React and Node 24. Open two screens and press **Test reconnect** on one. After eight seconds, compare the delivery IDs. A wide changes the score but leaves the legal ball count unchanged.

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

## First push
Create an empty GitHub repository called krikbuzz-live. Avoid initializing a second README. Run git config user.name and git config user.email and configure missing author details. Replace YOUR-USERNAME below. Inspect the staged file list before committing. Do not track .env or node_modules. Credit AI assistance honestly.

~~~powershell
git init -b main
git add .
git diff --cached --name-only
git check-ignore .env
git commit -m "feat: build MERN match centre with ordered replay and local checks"
git remote add origin https://github.com/YOUR-USERNAME/krikbuzz-live.git
git push -u origin main
~~~

For later changes use git status, git add with specific filenames, git diff --cached, git commit -m "describe the verified change", then git push. Do not create empty commits to fill a calendar.

## Free deployment
1. Check the [Northflank Sandbox](https://northflank.com/pricing) is offered at zero cost in your account. Do not enable pay-as-you-go or paid resources. Create a project, then provision the included free database as MongoDB if available. Keep it private. Copy its internal MongoDB URI from Connection details. Preserve authentication and TLS options. If unavailable, use Atlas Free with an allowed host egress address. Verify availability of that address first.
2. Connect GitHub with access to this repository. Create one combined service from main, build with the root Dockerfile, set one instance, and configure public HTTP port 3000. Use the generated HTTPS domain. Leave the Docker start command unchanged.
3. In runtime variables map MONGODB_URI to the database URI. Set GEMINI_API_KEY and optionally GEMINI_MODEL. Set NODE_ENV to production and omit LOCAL_CHAT. Set PORT to 3000. Set a health check on /api/health. Deploy. Confirm the app loads in a private browser. Never run two copies against this database. Schedule deployments outside testing sessions.
4. Verify on Wi-Fi and phone data. Sync your laptop clock, then run npm.cmd run probe -- https://YOUR-HOST against your own app. Repeat three times. Record timestamps and maximum observed delays. If the first delivery is late, distinguish connection setup time from steady-state delivery. A local timing result cannot establish internet performance.
5. Watch storage usage. At a 2.7 second target interval there are about 32,000 documents/day plus indexes. Check quotas each day and do not purge required replay history during judging. If Sandbox is unavailable, a sleeping free host is only a preview and risks missing the always-live requirement.

## Code tour
- game.js applies one outcome to the previous state. Overs use quotient and remainder, run rate uses six times runs divided by legal deliveries. Outcomes Wd and Nb add one extra only. W is a wicket with no runs. Player names are simulated shirt numbers. Every round starts with Kolkata. The chase ends at target. No real cricket data is required.
- server.js serves the React build, MongoDB collections, bearer sessions, HTTP routes, WebSocket hub and simulator. Sessions expire after 24 hours. Sign-out deletes the current hashed session from MongoDB, leaving other devices signed in. Public reads include matches, balls, leaderboard and chat. Writes and Ask require a fan or admin. Simulate requires admin.
- client.jsx stores the latest 25 balls for offline display. On first visit it requests a recent window. On reconnect it requests every delivery after the saved cursor. The service worker caches the app shell. Voice input is optional on supported browsers with microphone permission. Review the transcript before sending.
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
| POST /api/matches/demo/chat | {"text":"Great shot!"} |
| POST /api/matches/demo/ask | {"question":"Who is the top scorer?"} → answer and seq |
| POST /api/matches/demo/simulate | admin triggers one delivery |

Prediction windows use one-based innings and over numbers. At the first delivery, including an extra, the current over locks. During an over predict the next over in that innings. At an innings boundary the first over opens briefly. The key includes the round so future games can reuse over numbers. A shortened final over is scored when the innings ends. Adjacent buckets earn three points in either direction. Unplayed overs earn nothing.

## Limitations to verify
Single process only. Large HTTP history reads are unpaginated. Chat throttling resets on restart. A prolonged database outage needs restart/recovery testing. Delivery timing depends on the host, database and network. Commentary can repeat. Test real moderation and unsupported questions before claiming AI completion. Offline display needs a previous online visit. Browser voice availability varies. No Redis, background push or innings summary is included.

## Match dashboard

- GET /api/matches/demo/round returns the current round up to the last committed sequence. The scorecard merges it with the live feed by sequence. Demo names map to numbered batters. Each over has an assigned fictional bowler. The demo records a single extra for each wide or no-ball.
- The second innings estimate uses the simulator's weighted outcomes. It counts paths that reach the target before 30 legal balls or ten wickets. It excludes ties and represents this simulation only.
- Ask keeps the last eight replies with their delivery numbers in the current browser tab until sign-out. Voice recognition requires browser support and permission. Review the transcript before sending.
- The theme and recent feed survive reloads. The scorecard needs an online round snapshot. For offline testing, first visit online and refresh once the service worker is active.

### Fixtures and history

Upcoming lists the next ten simulated T5 matches in order. A new round starts after both innings finish. Ten city teams play all 45 pairings and then repeat with batting order reversed. Names and squads are fictional. No external live scores or fixed start times are used.

The server records the batting order with each delivery. Older Kolkata–Mumbai rounds remain unchanged, including an innings in progress at upgrade. History shows up to ten completed matches, using GET /api/matches/demo/history. Open a result for both innings.
