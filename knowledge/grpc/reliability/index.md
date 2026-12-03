---
schema: topic-index/v1
kind: subtopic
topic: grpc/reliability
last-updated: 2026-12-04
---

# gRPC reliability

How a gRPC call ends when things go wrong: deadlines and their propagation down a call chain, cancellation, retry and hedging policies in the service config, wait-for-ready, and which status code to return. Not covered: keepalive and dead connections (see the legacy `../stale-connection-keepalive.md`), load balancing (see `../operations/` once written).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [deadlines-cancellation-retries.md](deadlines-cancellation-retries.md) | concept | No default deadline; deadline and cancel propagation through a chain; the handler must stop itself; retry policy rules (codes, commit on headers, cap of 5, one deadline for all attempts) | verified |
| [deadlines-cancellation-retries-deep-dive.md](deadlines-cancellation-retries-deep-dive.md) | deep-dive | grpc-go v1.85.0 lab with 15 cases: deadline chain, client cancel, policy vs transparent retry, committed calls, `maxAttempts` cap, wait-for-ready, status-code choice; synthesized into the concept doc above | draft |

## References
- [gRPC guides](https://grpc.io/docs/guides/) — gRPC project, living. Backs: subtopic scope.

## Related
- `grpc/stale-connection-keepalive.md` — legacy keepalive deep dive.
