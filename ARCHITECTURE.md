# KrikBuzz Live architecture

One Node.js process owns the simulator and the sockets for match ID `demo`. Each new game increments the round. A delivery keeps its sequence number across innings, games and server restarts.

```mermaid
flowchart TD
  Fan[React browser] -->|HTTP and bearer token| API[Express API]
  Timer[Simulator clock] --> Queue[Ordered work queue]
  API -->|Prediction or admin delivery| Queue
  Queue -->|Write delivery or pick| DB[(MongoDB)]
  API <-->|Sessions, history and chat| DB
  Queue -->|Committed ball| Hub[WebSocket hub]
  DB -->|Ordered replay| Hub
  Hub -->|Replay then live events| Fan
  Queue -->|Asynchronous commentary| AI[AI module]
  API -->|Ask and moderation| AI
  AI <-->|Constrained choices| Model[Gemini]
  AI -->|Commentary update| Hub
```

## Data model

| Collection | Purpose and constraints |
|---|---|
| users | Unique email, name, salted scrypt password hash, role and moderation state. |
| sessions | Token digest as ID, user reference and expiry. A TTL index cleans up expired rows. Logout removes one session. |
| matchTosses | One toss per round. A bat or field decision determines the innings order before play. |
| balls | Unique seq, round, innings, team, over, outcome, running score and optional commentary. A round and seq index supports scorecards. |
| picks | Unique combination of round, innings, over and user. A bucket is stored before settlement. Only scored picks contribute to rankings. |
| chats | Approved messages for the single demo room. The recent history endpoint loads up to 30. |

## Delivery and reconnection

1. The simulator and predictions use one ordered queue. The next delivery uses the last committed state. A wide or no-ball locks predictions even though it consumes no legal ball.
2. MongoDB records the ball before broadcast. The default clock targets 2.4 seconds between deliveries, including transitions. A slow write can delay play. Commentary runs asynchronously.
3. A fan who last saw 105 connects to `/ws?matchId=demo&since=105`. If the server has 110, it sends 106–110 in order. The last 64 committed deliveries are held in memory. Larger gaps use an ordered database cursor up to the captured sequence while new events wait on the socket.
4. The hub drains queued events after replay. Only ball messages advance the cursor. The browser ignores duplicates and reconnects on a gap. The visible feed retains 25 deliveries. Scorecard combines a round snapshot and live balls by sequence.
5. The service worker caches the shell. Opening Scorecard online saves the current round in browser storage. A matching saved round can be read offline. Offline writes are unavailable.

## Predictions and AI

The first delivery closes an over to new picks. The unique index also rejects duplicate submissions. At settlement, exact guesses earn 10, neighbouring buckets earn 3 and other guesses earn 0. The hub sends the updated leaderboard.

Ask computes supported facts from stored deliveries. Common questions resolve locally. For ambiguous wording the model can choose a supported fact, while the application supplies the numbers. Unsupported questions receive a refusal. Commentary uses cached model choices among approved phrases and appends the actual score. If the model times out, local wording keeps the feed running. In production an unavailable moderation decision prevents publishing and does not add a strike.

## Trade-offs and scaling

A single writer simplifies ordering. Running independent replicas would create competing simulators, inconsistent in-memory limits and separate socket audiences. The delivery write, scoring and broadcast are separate operations. Recovery after a crash during settlement needs reconciliation.

At 100,000 fans, socket memory, network bandwidth and slow receivers are likely bottlenecks. A future deployment could use one elected writer, multiple WebSocket workers, Redis pub/sub and shared rate limits. Workers would recover gaps from MongoDB by sequence. Bound slow-client queues and reconnect lagging fans. Monitor event loop lag, database latency, storage and replay duration. The public HTTP history endpoint can return large responses for old cursors.

## Verification

Follow [the setup and test instructions](./README.md). Run the probe against the intended deployment. Compare the slowest live delivery with the one-second target and verify replay against HTTP history separately. Local timings do not establish production latency.
