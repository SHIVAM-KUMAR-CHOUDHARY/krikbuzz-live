# Shivam's six sessions • 22–27 December 2026 • IST
Official close Sunday 27 December at 11:59 PM. Personal submission target 8 PM. Reserve the final hours for upload or account issues. Project and walkthrough each carry half of the result. Use one or two genuine commits per day when you have a tested change. Push after each working milestone. This starter already contains the main features. Learn them, verify them and improve them before submitting.

## Tue 22 • 150 min • First working match
- 20 min • Check access to free hosting, Groq and GitHub immediately.
- 35 min • Follow README setup and run the tests. Keep the database local today.
- 35 min • Trace a wide, a wicket and a sixth legal ball in game.js. Compute runs and rate by hand. Check against the browser.
- 30 min • Register a fan, open two tabs, pause one, verify consecutive IDs. Run the local probe.
- 30 min • Review staged files and push the baseline. Start a private evidence log with date, commit, test, result and remaining issues.
- Explain aloud why the delivery sequence must never reset at a new innings.

## Wed 23 • 165 min • Public deployment and permissions
- 60 min • Follow free deployment instructions. Use a separate database. Check health, demo and WebSocket in an incognito tab.
- 35 min • Test signup with an attempted admin role. Check 401 without credentials, 403 as fan and a successful admin call using a separate controlled account.
- 40 min • Add a logout route that removes the hashed session and test that the old token fails. Link it to the sign-out button.
- 30 min • Run the hosted probe and document results. Push the tested logout change and deployment notes. Fix any hosting blocker before optional work.
- Suggested commit — feat: revoke bearer sessions on sign out

## Thu 24 • 150 min • Realtime and predictions
- 35 min • Write down the high-water mark during a reconnect. Verify the last four missed events against /balls?since= in the browser.
- 40 min • Put two test fans in different buckets. Try sending the same over twice, then again after its first ball. Check 409 and the leaderboard after six legal balls.
- 45 min • Add tests for a wide opening an over, a successful chase midway through an over and duplicate simultaneous submissions. Check the database contains one pick.
- 30 min • Run the probe on the hosted domain three times. Save actual maxima and failures. Push tests and results.
- Suggested commit — test: cover prediction races and replay boundaries

## Fri 25 • 150 min • AI and chat
- 30 min • Confirm the hosted key and model work. Inspect new line messages on the socket. Check that commentary is stored by sequence.
- 40 min • Compare top scorer, wickets, score and run rate to the same sequence in MongoDB. Ask about weather and a future winner. Both must be refused. If a question maps wrongly, tighten allowed intents.
- 35 min • Test friendly chat in two sessions, abuse returning 422 and six rapid attempts returning 429. Verify moderation with a phrase outside the local word list. Test model failure locally.
- 45 min • Improve repeated commentary using several validated phrases per outcome. If requiring fresh model output for each ball, batch recent deliveries by sequence within the actual free quota. Reject missing IDs or unsupported details. Keep broadcasting scores immediately. Push only after testing.
- Suggested commit — feat: improve grounded commentary and refusal tests

## Sat 26 • 165 min • Product and rehearsal
- 40 min • Test at 360 px, keyboard-only, slow network, empty chat and expired login. Move important errors next to inputs. Check screen-reader labels.
- 30 min • Use the site online, switch offline and reload. Verify the saved score is labelled offline. Test microphone permission granted and denied. If unsupported, use text.
- 35 min • Add real phone screenshots and an architecture description to the README. Credit assistance, list limitations and remove private details.
- 40 min • Run the 20-minute rehearsal twice. Practice with code open and then without notes.
- 20 min • Push tested fixes. Stop adding features. Check every submission field and repository permission.
- Suggested commit — docs: add verified mobile demo and architecture notes

## Sun 27 • 120 min • Submit by 8 PM
- 45 min • Start by 6 PM. Use a fresh browser, phone data and a new fan. Verify every endpoint and repeat the public probe. Confirm the simulator keeps advancing without an admin click.
- 25 min • Review logs, database capacity, provider limits, CI status and secrets. Push only essential fixes and retest the deployed commit.
- 20 min • Deliver one uninterrupted rehearsal.
- 30 min • Submit requested links and fields, reopen the receipt and save proof. Keep services and credentials active for evaluation.
- Suggested commit only if needed — docs: record final public verification

## 20-minute walkthrough
1. Minutes 0–2 • Show the live match and sign in. Explain the five-over choice and the demo ID.
2. Minutes 2–6 • Pause one tab. If the last received ID is 80 and the database reaches 83, replay 81–83 in ascending order. Queue 84 if it arrives during the query. Drain the queue before normal streaming. Show server.js and the client's gap check.
3. Minutes 6–9 • Trace a wide. Explain the serial queue for ordering predictions with deliveries and the unique MongoDB index. Give a seven-run example. A 6-10 pick gets 10 points and each neighbour gets 3.
4. Minutes 9–12 • Show fan and admin enforcement, the timestamp window for chat and a blocked message.
5. Minutes 12–16 • Ask who is top scorer and who will win. The LLM chooses a supported intent. The server calculates the answer from stored deliveries. Explain how extras are excluded. A wrong intent remains possible. Show how a model timeout affects text without holding up a ball.
6. Minutes 16–18 • Show mobile, offline state and test evidence. Distinguish the local measurement from the public one.
7. Minutes 18–20 • At 100,000 fans, measure outgoing bandwidth, socket memory, event-loop lag and slow consumers. Proposed next design uses one authoritative producer, multiple WebSocket gateways, Redis pub/sub for new events, shared rate limits and durable MongoDB replay. Redis pub/sub alone cannot restore missed messages. Do not claim this scale was tested.
