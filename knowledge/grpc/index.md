---
schema: topic-index/v1
kind: topic
topic: grpc
last-updated: 2026-12-04
---

# gRPC

How gRPC calls behave in production: deadlines, cancellation, retries and status codes (reliability), load balancing and name resolution on Kubernetes (operations), and keepalive on long-lived connections (legacy deep dive). Not covered: Protocol Buffers schema design, or a specific framework's wrapper (for example NestJS microservices) beyond the gRPC options it passes through.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [stale-connection-keepalive.md](stale-connection-keepalive.md) | legacy | Stale HTTP/2 connections and keepalive options in grpc-js, with a case study (a candidate synthesis source) | — |

## Subtopics
| Subtopic | Summary |
|---|---|
| [reliability/](reliability/index.md) | Deadlines and their propagation, cancellation, retry policy rules, wait-for-ready, choosing status codes |
| [operations/](operations/index.md) | Spreading calls across pods: headless Service, `dns:///`, `round_robin`, `MaxConnectionAge` |

## References
- [gRPC documentation](https://grpc.io/docs/) — gRPC project, living. Backs: topic scope.

## Related
- `kubernetes/networking/services-and-kube-proxy.md` — why a long-lived HTTP/2 connection sticks to one pod.
