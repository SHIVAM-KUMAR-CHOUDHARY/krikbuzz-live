# Day 2 deployment and permissions

Checked 23–24 December 2026 IST. The Node service runs on Railway with a separate MongoDB volume. Keep one simulator replica, use the private MongoDB URI through MONGODB_URI and leave credentials out of Git. The public endpoint is https://krikbuzz-live-production-1f202f52.up.railway.app.

## Checks

- Local permissions test with two separate accounts: signup ignored a requested admin role. Simulation returned 401 for a guest, 403 for a fan and 200 for a controlled admin.
- Local smoke test: logout invalidated the old bearer token and preserved a separate session. Four unit tests passed.
- Hosted health returned 200 and X-Server-Time. The browser loaded Mumbai 17/1 and replay through sequence 2984. Two hosted probes opened 50 sockets but timed out waiting for new deliveries (60 seconds and a 90-second diagnostic retry). No valid live latency result from these runs.
- Reproduction in an isolated local MongoDB: after sequence 1, a competing writer committed sequence 2. The old server stayed at 1. With recovery it adopted the stored outcome and reached 3. The local probe then received 4–8 on 50 clients with an 11 ms maximum upper bound. Replay matched HTTP history. This tests a possible cause, not a confirmed diagnosis of the hosted stall.

## Deployment verification

After deployment, check for advancing sequence numbers at /api/matches. A successful /api/health alone only confirms HTTP availability. Check Railway logs for recovered sequences or tick error codes. Monitor volume capacity because a previous index build hit the free-space threshold.

Run the following from the repository with Node 24 and installed dependencies.

```sh
npm run probe -- https://krikbuzz-live-production-1f202f52.up.railway.app
```

Record the actual hosted result. Require five consecutive live deliveries on each of 50 open sockets, a latency upper bound under 1000 ms, and agreement between replay and HTTP history. Socket setup time is reported separately.
