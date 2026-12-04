---
schema: topic-index/v1
kind: subtopic
topic: grpc/operations
last-updated: 2026-12-04
---

# gRPC operations

Running gRPC services: how calls are spread across server instances, name resolution with DNS, load-balancing policies, and server connection age, measured on Kubernetes. Not covered: proxies and service meshes, xDS, and gRPC health checking.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [load-balancing-on-kubernetes.md](load-balancing-on-kubernetes.md) | how-to | Headless Service + `dns:///` + `round_robin`, plus server `MaxConnectionAge` so scale-ups get traffic; checks and troubleshooting | verified |
| [load-balancing-on-kubernetes-deep-dive.md](load-balancing-on-kubernetes-deep-dive.md) | deep-dive | grpc-go v1.85.0 on k3s v1.36.7, 10 cases: ClusterIP vs headless with `pick_first` and `round_robin`, DNS answers, scale-up with and without `MaxConnectionAge`, the resolver's 30 s rule; synthesized into the how-to above | draft |

## References
- [gRPC guides](https://grpc.io/docs/guides/) — gRPC project, living. Backs: subtopic scope.

## Related
- `kubernetes/networking/services-and-kube-proxy.md` — kube-proxy and long-lived connections.
