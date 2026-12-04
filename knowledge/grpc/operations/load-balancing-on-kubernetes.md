---
schema: knowledge-doc/v1
type: how-to
topic: grpc/operations
status: verified
applies-to: ["grpc-go v1.85.0", "Kubernetes v1.36.7+k3s1 (rancher/k3s:v1.36.7-k3s1), kube-proxy iptables mode, CoreDNS 1.15.0"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [grpc/operations/load-balancing-on-kubernetes-deep-dive.md]
tags: [grpc, kubernetes, load-balancing, headless-service, round-robin, max-connection-age, grpc-go]
---

# Spread gRPC calls across pods on Kubernetes

## Summary
**TL;DR:** Add a headless Service next to the normal one, point the client at `dns:///<headless-name>:<port>` with the `round_robin` policy, and set `MaxConnectionAge` on the servers so clients re-resolve and find new pods. In the lab this turned 300 calls on one pod into 101 / 100 / 99 on three, and a scale-up from 3 to 5 pods reached all 5 within about 30 s of the client's start, where without `MaxConnectionAge` the new pods got no calls during the whole 80 s run. ✅[^lb][^dns][^l10][^l13][^l20][^l22] Corrected on 2026-12-04: this said "instead of never"; the lab ran 80 s, so "never" was not observed beyond that.

**Use this when:** one pod of a gRPC Deployment takes all the traffic from a client, or new pods stay idle after a scale-up.

**Not this doc:** why it happens, all ten lab cases and the resolver rule → [the deep dive](load-balancing-on-kubernetes-deep-dive.md); what kube-proxy does with connections → `kubernetes/networking/services-and-kube-proxy.md`.

**Abbreviations.** DNS: Domain Name System. LB: load balancing. GOAWAY: the HTTP/2 frame that tells a client to stop using a connection.

## Goal & prerequisites
**End state:** each client channel holds one connection per ready pod and rotates calls across them, and pods added later receive calls within about half a minute.

**Analogy:** instead of one phone line through a switchboard to whichever agent picks up, the caller gets every agent's direct number and asks them in turn, and agents hang up now and then so the caller checks the directory for new ones.

**Needs:** a gRPC client library with the DNS resolver and `round_robin` (grpc-go here), the server's Deployment and a Service with a selector, and the permission to add a Service. ✅[^nr][^lb]

## Steps
1. **Add a headless Service** with the same selector and port as the existing one; keep the ClusterIP Service for other clients. ✅[^svc][^l00]
   ```yaml
   apiVersion: v1
   kind: Service
   metadata: {name: grpc-echo-headless, namespace: grpclab}
   spec:
     clusterIP: None
     selector: {app: grpc-echo}
     ports: [{port: 50051, targetPort: 50051, name: grpc}]
   ```
2. **Point the client at it with the DNS resolver:** target `dns:///grpc-echo-headless.grpclab.svc.cluster.local:50051`. ✅[^nr][^l13]
3. **Select `round_robin`** in the client's service config; the default `pick_first` would still use one pod. ✅[^lb][^l12]
   ```go
   grpc.NewClient(target, grpc.WithTransportCredentials(insecure.NewCredentials()),
       grpc.WithDefaultServiceConfig(`{"loadBalancingConfig": [{"round_robin": {}}]}`))
   ```
4. **Set `MaxConnectionAge` on the server** so connections close now and then and the client re-resolves; give a grace period for calls in flight. ✅[^ka][^l22]
   ```go
   grpc.NewServer(grpc.KeepaliveParams(keepalive.ServerParameters{
       MaxConnectionAge: 10 * time.Second, MaxConnectionAgeGrace: 5 * time.Second}))
   ```
   10 s is the lab's value, chosen to make the effect fast to see; pick a production value from how quickly new pods must take load. ✅[^l22]

## Verify
1. **DNS returns one address per pod** (here from the k3s node to CoreDNS) ✅[^l14]:
   ```console
   $ nslookup grpc-echo-headless.grpclab.svc.cluster.local 10.43.0.10
   Address: 10.42.0.21
   Address: 10.42.0.22
   Address: 10.42.0.20
   ```
2. **Calls spread:** count the server IDs in replies. Expected, 300 calls on 3 pods: `total pods=3: …=101 …=100 …=99`. ✅[^l13]
3. **New pods get calls:** scale up while a client runs. Expected with `MaxConnectionAge` 10 s: the new pods appear in the per-10 s counts within about 30 s (`window t+40s pods=5: … about 39 each`), with `errors=0`. ✅[^l22]

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| All calls on one pod, target is the ClusterIP name | DNS returns only the cluster IP | Target the headless name with `dns:///` ✅[^dns][^l10][^l11] |
| All calls on one pod, target is headless | Policy is still `pick_first` | Set `round_robin` ✅[^lb][^l12] |
| New pods idle after a scale-up | grpc-go's DNS resolver, after a successful lookup, re-resolves only on request, at least 30 s apart (after a failed lookup it retries on a backoff timer); healthy connections never ask | Set server `MaxConnectionAge` ✅[^res][^rnow][^l20][^l22] |
| ClusterIP with `MaxConnectionAge` still uses one pod at a time | Each reconnect still goes to a single pod | Use the headless Service as well ✅[^l23] |

## Rollback
Remove the `loadBalancingConfig` and point the client back at the ClusterIP name, unset `MaxConnectionAge`, then delete the headless Service. The lab's ClusterIP path kept working throughout. ✅[^l10]

## Takeaways
- gRPC clients inside the cluster should use a headless Service with `dns:///` and `round_robin`, not the ClusterIP name. [rule-candidate]
- Set `MaxConnectionAge` (with a grace period) on gRPC servers behind a headless Service, so scale-ups get traffic. [rule-candidate]

## Verification status
- Verified: 15 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Custom Name Resolution](https://grpc.io/docs/guides/custom-name-resolution/) — gRPC project, living (retrieved 2026-12-04). Backs: DNS default, `dns:///`. [^nr]
- [Custom Load Balancing Policies](https://grpc.io/docs/guides/custom-load-balancing/) — gRPC project, living (retrieved 2026-12-04). Backs: `pick_first` default, `round_robin`. [^lb]
- [Service](https://kubernetes.io/docs/concepts/services-networking/service/) — Kubernetes project, living (retrieved 2026-12-04). Backs: headless Services. [^svc]
- [DNS for Services and Pods](https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/) — Kubernetes project, living (retrieved 2026-12-04). Backs: DNS records. [^dns]
- [grpc-go `internal/resolver/dns/dns_resolver.go` at v1.85.0](https://github.com/grpc/grpc-go/blob/v1.85.0/internal/resolver/dns/dns_resolver.go) — gRPC project, 2026. Backs: re-resolution rule. [^res]
- [grpc-go `keepalive/keepalive.go` at v1.85.0](https://github.com/grpc/grpc-go/blob/v1.85.0/keepalive/keepalive.go) — gRPC project, 2026. Backs: `MaxConnectionAge`, grace. [^ka]
- [grpc-go `clientconn.go` at v1.85.0](https://github.com/grpc/grpc-go/blob/v1.85.0/clientconn.go), with the other `ResolveNow` callers at the same tag — gRPC project, 2026. Backs: healthy connections never ask for a re-resolution (only a failed connection attempt, a closed transport or GOAWAY, or the `lazy` policy call `ResolveNow`). Excerpt read 2026-12-04: `research/_audit/t201-sources-2026-12-04/cloud/grpc-go-v1.85.0-resolvenow-callers.txt`. [^rnow]
- [out/00-smoke.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/00-smoke.txt) — lab, the two Services. [^l00]
- [out/10-clusterip-pick-first.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/10-clusterip-pick-first.txt) — lab. [^l10]
- [out/11-clusterip-round-robin.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/11-clusterip-round-robin.txt) — lab. [^l11]
- [out/12-headless-pick-first.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/12-headless-pick-first.txt) — lab. [^l12]
- [out/13-headless-round-robin.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/13-headless-round-robin.txt) — lab. [^l13]
- [out/14-dns-records.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/14-dns-records.txt) — lab. [^l14]
- [out/20-scale-up-no-max-age.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/20-scale-up-no-max-age.txt) — lab. [^l20]
- [out/22-scale-up-max-age-10s.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/22-scale-up-max-age-10s.txt) — lab. [^l22]
- [out/23-clusterip-pick-first-max-age.txt](../../../research/grpc/load-balancing-on-kubernetes-2026-12-04/out/23-clusterip-pick-first-max-age.txt) — lab. [^l23]
- `grpc/operations/load-balancing-on-kubernetes-deep-dive.md` — the deep dive this doc was distilled from.

## Related
- [Deep dive: gRPC load balancing and name resolution on Kubernetes](load-balancing-on-kubernetes-deep-dive.md)
- `kubernetes/networking/services-and-kube-proxy.md`
- [Deadlines, cancellation and retries](../reliability/deadlines-cancellation-retries.md)
