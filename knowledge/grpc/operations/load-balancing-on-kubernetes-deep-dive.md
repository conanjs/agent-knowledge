---
schema: deep-dive/v1
topic: grpc/operations
status: draft
applies-to: ["grpc-go v1.85.0 on go1.27.4", "Kubernetes v1.36.7+k3s1 (rancher/k3s:v1.36.7-k3s1), kube-proxy iptables mode, CoreDNS 1.15.0"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: grpc/operations/load-balancing-on-kubernetes.md, on: 2026-12-04 }
tags: [grpc, kubernetes, load-balancing, name-resolution, headless-service, round-robin, pick-first, max-connection-age, grpc-go]
---

# gRPC load balancing and name resolution on Kubernetes

## Summary
**TL;DR:** A gRPC channel keeps one long-lived HTTP/2 connection per address and sends every call over it. Through a normal ClusterIP Service the client sees one address, so kube-proxy balances only the **connection**, and every call lands on one pod. A **headless** Service makes DNS return every pod's IP, and the `round_robin` policy then spreads calls across all of them. grpc-go's DNS resolver does not poll after a successful lookup, so pods added later get no traffic until a connection closes; a server `MaxConnectionAge` closes connections on purpose, which makes the client re-resolve and pick up new pods. ✅[^lb][^svc][^dns][^res][^l10][^l13][^l20][^l22]

**Use this when:** one pod of a gRPC service is hot while the others idle; a scaled-up gRPC Deployment gets no traffic on its new pods; choosing between a headless Service, `MaxConnectionAge` and a proxy.

**Depth:** what the client sees through each Service type (DNS records, EndpointSlices); `pick_first` vs `round_robin` on both; scale-up with and without `MaxConnectionAge`; `MaxConnectionAge` on a ClusterIP; the grpc-go resolver's re-resolution rule. One k3s lab, 10 cases. Not run: health checking, xDS, a proxy or Gateway `GRPCRoute`.

**Abbreviations.** HTTP/2: version 2 of the Hypertext Transfer Protocol. DNS: Domain Name System. LB: load balancing. RPC: remote procedure call. VIP: virtual IP (the Service's cluster IP). GOAWAY: the HTTP/2 frame a server sends to say "open no new streams on this connection". xDS: the Envoy discovery-service APIs.

## 1. Mental model

**Analogy:** a call centre with three agents. A ClusterIP Service is a switchboard that connects each **phone line** to one agent; gRPC keeps one line open all day and asks every question on it, so one agent answers everything. A headless Service hands the caller the agents' direct numbers; `round_robin` opens a line to each and asks them in turn. `MaxConnectionAge` is an agent hanging up every 10 s so the caller redials, and checks the directory for new agents while doing so.

**Artifact:** the same 300 calls, two targets ✅[^l10][^l13]:

```text
target=grpc-echo.grpclab.svc.cluster.local:50051 lb=pick_first
total pods=1: grpc-echo-7cd8b6b657-xcqn8=300
target=dns:///grpc-echo-headless.grpclab.svc.cluster.local:50051 lb=round_robin
total pods=3: grpc-echo-7cd8b6b657-4tmwd=101 grpc-echo-7cd8b6b657-qb52v=100 grpc-echo-7cd8b6b657-xcqn8=99
```

## 2. The actors

- **Client application:** creates one channel for a target and makes calls on it. ✅[^l10]
- **Name resolver (grpc-go DNS resolver):** turns the target into a list of addresses; DNS is the default, written `dns:///host:port`. ✅[^nr] After a successful lookup it resolves again only when asked (`ResolveNow`), and never more often than every 30 s; after a failed lookup it retries on its own, on an exponential backoff timer. ✅[^res] Corrected on 2026-12-04: this sentence had no "after a successful lookup" condition, and the error path does poll.
- **LB policy:** `pick_first` (default) connects to the first address that works and sends everything there; `round_robin` connects to every address and rotates calls. ✅[^lb]
- **CoreDNS:** answers the Service name with the cluster IP, or for a headless Service with the IPs of all the pods the Service selects ✅[^dns]; in the lab, the three ready pods ✅[^l14]. Corrected on 2026-12-04: this read "every ready pod's IP"; the DNS page says "all of the Pods selected by the Service" for Service records and mentions readiness only for pod hostname records.
- **kube-proxy:** forwards traffic for a ClusterIP Service to its pods; a headless Service gets no VIP, no kube-proxy handling and no platform load balancing. ✅[^svc] In the lab one channel stayed on one pod, and only a new connection moved to another pod, so the choice is made per connection, not per call. ✅[^l10][^l23]
- **Server:** with `MaxConnectionAge` set, closes each connection after that age (±10 % jitter) with a GOAWAY; the default is never. ✅[^ka]

## 3. What the client sees

| Name | DNS answer in the lab | Source |
|---|---|---|
| `grpc-echo.grpclab.svc.cluster.local` (ClusterIP) | `10.43.229.54`, one address | ✅[^dns][^l14] |
| `grpc-echo-headless.grpclab.svc.cluster.local` (`clusterIP: None`) | `10.42.0.21`, `10.42.0.22`, `10.42.0.20`, one per pod | ✅[^dns][^l14] |

The kubernetes.io DNS page says headless clients "are expected to consume the set or else use standard round-robin selection from the set". ✅[^dns]

## 4. The four combinations (3 pods, 300 calls each)

| Target | LB policy | Result | Why |
|---|---|---|---|
| ClusterIP | `pick_first` | 1 pod, 300 | One address, one connection ✅[^l10] |
| ClusterIP | `round_robin` | 1 pod, 300 | `round_robin` has one address to rotate over ✅[^l11] |
| headless `dns:///` | `pick_first` | 1 pod, 300 | The first address that connects takes all ✅[^lb][^l12] |
| headless `dns:///` | `round_robin` | 3 pods, 101 / 100 / 99 | One connection per pod, calls rotate ✅[^lb][^l13] |

So the fix needs both halves: an address per pod (headless) **and** a policy that uses them (`round_robin`). ✅[^l11][^l12][^l13]

## 5. Scaling up: the resolver does not poll

grpc-go's DNS resolver, after a successful lookup, waits for a `ResolveNow` request and at least `MinResolutionInterval` (30 s) before the next lookup; there is no timer that re-reads DNS. ✅[^res] In grpc-go v1.85.0, leaving out xDS and grpclb, three things call `ResolveNow`: a connection attempt that fails on every address, a connected transport that closes or receives a GOAWAY, and the `lazy` policy when its child rejects the resolver's update; `pick_first`, `round_robin` and `endpointsharding` never call it. ✅[^rnow] So while every connection stays healthy, nothing asks for a new lookup, and the address list stays as it was at start-up. ✅[^rnow][^l20] One more path to a new lookup: a channel that has had no call for its idle timeout (30 min by default) shuts its resolver down and builds a new one on the next call. ✅[^rnow] (Settled on 2026-12-04 from the grpc-go v1.85.0 source; this read "Analysis, ours: with healthy connections nothing calls `ResolveNow`, so the address list stays as it was at start-up. ⚠️ unverified (the lab shows the effect, not the call path)".)

| Lab (headless, `round_robin`, 80 s, scale 3 → 5 about 10 to 12 s in) | Windows | Source |
|---|---|---|
| No `MaxConnectionAge` | All 7 windows: the same 3 pods, about 65 calls each; the 2 new pods got none | ✅[^l20] |
| `MaxConnectionAge` 10 s (+5 s grace) | Up to t+30 s: 3 pods, about 65 each; from the t+40 s window: 5 pods, about 39 each; 0 errors | ✅[^l21][^l22] |

Corrected on 2026-12-04: the table header said "scale 3 → 5 at about 12 s". The raw outputs' header line says "scaled to 5 replicas about 10 s in", and `run.sh` scales 12 s after `kubectl run` starts the client pod, before the client's own t+0; the exact moment was not logged. ✅[^l20][^l22]

The 30 s gap after start-up matches the resolver's minimum interval. `NewClient` does no I/O; the client's first call, made right after it records t+0, takes the channel out of idle mode, which starts the resolver, and the resolver looks up at once. ✅[^rnow][^res] The servers' GOAWAY after 10 s ± 10 % ✅[^ka] makes the client call `ResolveNow` ✅[^rnow], but after a successful lookup the resolver waits until 30 s after that lookup before the next one ✅[^res], so the earliest re-resolution was about t+30 s. The lab fits: 3 pods up to the t+30 s window, then all 5 pods with 38 to 40 calls each in the window from t+30 to t+40 s. ✅[^l22] The moment of the re-resolution itself was not logged (10 s windows, one run). (Settled on 2026-12-04 from the grpc-go v1.85.0 source; this read "The 30 s gap after start-up matches the resolver's minimum interval: the first lookup was at t+0, so the earliest re-resolution after a GOAWAY was about t+30 s. ⚠️ unverified (analysis, ours: timing read from 10 s windows, one run)".)

## 6. MaxConnectionAge on a ClusterIP

With a ClusterIP target and `pick_first`, `MaxConnectionAge` 10 s did move the traffic between pods, but only one pod at a time: windows of 197; 14 + 181; 173 + 23; 195; 196, three pods over 60 s, 0 errors. ✅[^l23] Each reconnect is a new TCP connection that kube-proxy may send to any pod, including the same one again: in iptables mode, the lab's mode, kube-proxy picks a backend at random when a client connects, unless session affinity is set, and the lab's Services left it at the default `None`. ✅[^vip] (Settled on 2026-12-04 from the Kubernetes "Virtual IPs and Service Proxies" page; this was "⚠️ unverified (analysis, ours)".) It evens load out over many clients and over time, not across calls of one client.

## 7. Options compared

| Option | Spreads one client's calls | Sees new pods | Cost | Evidence |
|---|---|---|---|---|
| ClusterIP, any policy | No | Only per new connection | Nothing to change | ✅[^l10][^l11] |
| Headless + `round_robin` | Yes | Not until a connection closes | Client config; DNS must list ready pods | ✅[^l13][^l20] |
| Headless + `round_robin` + server `MaxConnectionAge` | Yes | Yes, within about 30 s plus the age | Periodic reconnects | ✅[^l22] |
| ClusterIP + `MaxConnectionAge` | No, one pod at a time | Per reconnect | Periodic reconnects | ✅[^l23] |
| A Gateway with a `GRPCRoute`, or another L7 proxy or service mesh | The Gateway matches each gRPC request and forwards it to a backend Service, with optional per-request weights ✅[^grpcroute]; how one Service's pods share the calls is up to the implementation ⚠️ unverified | ⚠️ unverified | Extra hop and component ⚠️ unverified (analysis, ours) | Not run; the mesh case is not in the sources read |
| gRPC's own xDS support ("proxyless gRPC") | Done in the client, by the resolver and LB policies, which get the endpoints from an xDS server ✅[^a27][^proxyless]; per-call spread not checked ⚠️ unverified | ⚠️ unverified (depends on the xDS server) | No proxy hop; an xDS server to run ✅[^a27] | Not run |

Corrected on 2026-12-04: the last two rows were one row, `An L7 proxy or service mesh, Gateway GRPCRoute, xDS` with "Per request, by the proxy", "Yes", "Extra hop and component" and "⚠️ unverified (not run, not in the sources read)". gRPC's xDS support runs in the client, with no proxy in the path ✅[^a27], so "by the proxy" and "extra hop" do not hold for it.

## 8. Edge cases

| Case | What happens | Evidence |
|---|---|---|
| `round_robin` against a ClusterIP name | Still one pod: one address | ✅[^l11] |
| Headless target without `round_robin` | Still one pod: `pick_first` is the default | ✅[^lb][^l12] |
| Scale-up with long-lived connections | New pods idle | ✅[^l20] |
| `MaxConnectionAge` with in-flight calls | 0 errors in the lab with a 5 s grace and 50 ms unary calls | ✅[^l22][^l23] |
| Long streaming calls with `MaxConnectionAge` | Cut after the grace period ends: the server sends a GOAWAY at `MaxConnectionAge`, then closes the connection `MaxConnectionAgeGrace` later, open streams or not. The grace defaults to infinity, so with no grace set the server never forces the close | ✅[^ka][^kasrv] (grpc-go v1.85.0 source; streams not run. Settled on 2026-12-04; this cell said "Cut after the grace period ends" and was "⚠️ unverified (analysis, ours: the grace forces the close; streams not run)") |

## References
- [Custom Name Resolution](https://grpc.io/docs/guides/custom-name-resolution/) — gRPC project, living (retrieved 2026-12-04). Backs: §2 DNS is the default, `dns:///` syntax. [^nr]
- [Custom Load Balancing Policies](https://grpc.io/docs/guides/custom-load-balancing/) — gRPC project, living (retrieved 2026-12-04). Backs: §2, §4 `pick_first` default and behaviour, `round_robin`. [^lb]
- [Service](https://kubernetes.io/docs/concepts/services-networking/service/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §2 headless Services get no VIP and no kube-proxy handling. [^svc]
- [DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/) — Kubernetes project, living (retrieved 2026-12-04). Backs: §3 records of normal and headless Services. [^dns]
- [grpc-go `internal/resolver/dns/dns_resolver.go` at v1.85.0](https://github.com/grpc/grpc-go/blob/v1.85.0/internal/resolver/dns/dns_resolver.go) — gRPC project, 2026. Backs: §2, §5 re-resolution only on `ResolveNow`, at least 30 s apart. Excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/grpc-go-v1.85.0-dns-resolver.txt`. [^res]
- [grpc-go `keepalive/keepalive.go` at v1.85.0](https://github.com/grpc/grpc-go/blob/v1.85.0/keepalive/keepalive.go) — gRPC project, 2026. Backs: §2 `MaxConnectionAge`, GOAWAY, jitter, default; §8 `MaxConnectionAgeGrace` and its default. Excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/grpc-go-v1.85.0-keepalive-max-age.txt`. [^ka]
- [grpc-go `clientconn.go` at v1.85.0](https://github.com/grpc/grpc-go/blob/v1.85.0/clientconn.go), with `internal/transport/http2_client.go`, `balancer/lazy/lazy.go`, `stream.go` and `dialoptions.go` at the same tag — gRPC project, 2026. Backs: §5 who calls `ResolveNow` (failed connection attempt, closed transport or GOAWAY, `lazy` policy; none in `pick_first`, `round_robin`, `endpointsharding`), `NewClient` does no I/O, the first call leaves idle mode and starts the resolver, idle timeout 30 min. Excerpt read 2026-12-04, with the `git grep` file lists: `research/_audit/t201-sources-2026-12-04/cloud/grpc-go-v1.85.0-resolvenow-callers.txt`. [^rnow]
- [grpc-go `internal/transport/http2_server.go` at v1.85.0](https://github.com/grpc/grpc-go/blob/v1.85.0/internal/transport/http2_server.go), with `controlbuf.go` and `defaults.go` — gRPC project, 2026. Backs: §8 GOAWAY at the age, forced close after the grace, grace default infinity. Excerpt: `research/_audit/t201-sources-2026-12-04/cloud/grpc-go-v1.85.0-keepalive-max-age.txt`. [^kasrv]
- [Virtual IPs and Service Proxies](https://kubernetes.io/docs/reference/networking/virtual-ips/) — Kubernetes project, living (retrieved 2026-12-04; read as source from kubernetes/website at commit `d1d4cc6b`). Backs: §6 iptables mode picks a backend at random when a client connects; session affinity default `None`. Excerpt: `research/_audit/t201-sources-2026-12-04/cloud/k8s-website-virtual-ips.txt`. [^vip]
- [GRPCRoute](https://gateway-api.sigs.k8s.io/reference/api-types/grpcroute/) — Kubernetes Gateway API project, living (retrieved 2026-12-04; read as source from kubernetes-sigs/gateway-api at commit `50e133eb`). Backs: §7 a Gateway routes gRPC requests to Services, per-request weights. Excerpt: `research/_audit/t201-sources-2026-12-04/cloud/gateway-grpcroute-and-grpc-xds.txt`. [^grpcroute]
- [gRFC A27: xDS-Based Global Load Balancing](https://github.com/grpc/proposal/blob/master/A27-xds-global-load-balancing.md) — gRPC project (Mark D. Roth), 2020 (read at grpc/proposal commit `80f4562c`, 2026-12-04). Backs: §7 xDS in the gRPC client through the resolver and LB policies, which talk to an xDS server. Excerpt: `research/_audit/t201-sources-2026-12-04/cloud/gateway-grpcroute-and-grpc-xds.txt`. [^a27]
- [Configuring proxyless gRPC with Kubernetes Gateway API and OpenTelemetry metrics for Cloud Service Mesh now available in preview](https://grpc.io/blog/proxyless-grpc/) — gRPC project blog, 2024 (retrieved 2026-12-04). Backs: §7 the term "proxyless gRPC". Excerpt: `research/_audit/t201-sources-2026-12-04/cloud/gateway-grpcroute-and-grpc-xds.txt`. [^proxyless]
- [Lab README](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/README.md) — `research/grpc/load-balancing-on-kubernetes-2026-12-04/`: Go sources, manifest, `run.sh`, `go.mod`, `go.sum`, `sources.md`, run history; grpc-go v1.85.0, k3s v1.36.7, 2026-12-04.
- [out/10-clusterip-pick-first.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/10-clusterip-pick-first.txt) — ClusterIP, `pick_first`. [^l10]
- [out/11-clusterip-round-robin.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/11-clusterip-round-robin.txt) — ClusterIP, `round_robin`. [^l11]
- [out/12-headless-pick-first.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/12-headless-pick-first.txt) — headless, `pick_first`. [^l12]
- [out/13-headless-round-robin.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/13-headless-round-robin.txt) — headless, `round_robin`. [^l13]
- [out/14-dns-records.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/14-dns-records.txt) — DNS answers. [^l14]
- [out/20-scale-up-no-max-age.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/20-scale-up-no-max-age.txt) — scale-up, no max age. [^l20]
- [out/21-max-age-env.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/21-max-age-env.txt) — servers with max age. [^l21]
- [out/22-scale-up-max-age-10s.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/22-scale-up-max-age-10s.txt) — scale-up with max age. [^l22]
- [out/23-clusterip-pick-first-max-age.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/23-clusterip-pick-first-max-age.txt) — ClusterIP with max age. [^l23]

## Related
- [Spread gRPC calls across pods on Kubernetes](load-balancing-on-kubernetes.md): the how-to distilled from this dive.
- `kubernetes/networking/services-and-kube-proxy.md`: how kube-proxy balances connections.
- [Deadlines, cancellation and retries](../reliability/deadlines-cancellation-retries.md): what a call does when its pod goes away.
