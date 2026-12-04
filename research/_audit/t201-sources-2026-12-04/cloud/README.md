# T-201 cloud group: gRPC, Kubernetes and Go claims settled from source (2026-12-04)

**What.** The source-only claims of T-201 for gRPC, Kubernetes and Go (plan: `research/_audit/t200-plan-2026-12-04/README.md` §4). Each claim was settled by reading an official doc or the project's source at the version the doc is about. No lab was run.

**Who and how.** A Claude Code subagent (Opus 5.5) on Windows 11, 2026-12-04, Git Bash.
- **Source code:** shallow clones of the release tags, into a session scratch folder outside the repository:
  - `git clone --depth 1 --branch v1.85.0 https://github.com/grpc/grpc-go`: commit `c9ab42cdb0a2b3e7b9d5510ebbc999638ee41eb7`, 3.5 MB `.git`.
  - `git clone --depth 1 --filter=blob:none --sparse --branch v1.36.7 https://github.com/kubernetes/kubernetes`: commit `496e42aee60ca4016d24780737a885cdfabee2a7`, tag object `d3c95db5…`, only the files below checked out, 5.3 MB `.git`.
  - `git clone --depth 1 --filter=blob:none --sparse --branch go1.27.4 https://github.com/golang/go`: commit `7b2881024c95a11ddb86663a616340aa3a88b67f`, only the files below checked out, 2.4 MB `.git`.
- **Docs pages:** read as Markdown source with `curl` from `raw.githubusercontent.com` at the repositories' `main` commit of 2026-12-04:
  - kubernetes/website `d1d4cc6b9a60eb78e6943a64cea4b2da99ae0f4f`;
  - kubernetes/community `66c4e8d5510591da8a44b1c30b4e8aa140607891`;
  - kubernetes-sigs/gateway-api `50e133ebcc5c49c14e8d4b72ad5c1dfa6a40d64d`;
  - grpc/grpc.io `88ec59ee360ea23b1212ed6bbb12959747ac88e3`;
  - grpc/proposal `80f4562cb5f659ab4c7c4ba07e83d9d29b495009`.
- **Live pages:** every live page answered HTTP 200 on 2026-12-04, and the key sentence was found in its HTML with `curl … | grep -o`:
  - Virtual IPs ("A backend is chosen (either based on session affinity or randomly)");
  - Garbage Collection ("Kubernetes checks for and deletes objects that no longer have owner");
  - Wait-for-Ready ("The deadline still applies");
  - Deadlines ("By default, gRPC does not set a deadline");
  - GRPCRoute ("BackendRefs defines the API objects to which matching requests should be sent").
- **Excerpts:** written by a small script that prints the given line ranges with the source file's own line numbers, under a `== <URL>#L<a>-L<b>` header. Docs are quoted only as far as the claim needs.

## Files

| File | Source | Lines kept |
|---|---|---|
| `grpc-go-v1.85.0-dns-resolver.txt` | grpc-go v1.85.0 `internal/resolver/dns/dns_resolver.go` | `MinResolutionInterval`; watcher start; `ResolveNow`; the watcher loop |
| `grpc-go-v1.85.0-resolvenow-callers.txt` | grpc-go v1.85.0 `clientconn.go`, `internal/transport/http2_client.go`, `resolver_wrapper.go`, `balancer_wrapper.go`, `balancer/lazy/lazy.go`, `stream.go`, `dialoptions.go`; plus the `git grep -l ResolveNow` file lists | `NewClient` does no I/O; leaving idle mode builds the resolver; the two `resolveNow` calls in `addrConn`; GOAWAY calls `onClose`; idle timeout 30 min; no `ResolveNow` in `pick_first`, `round_robin` or `endpointsharding` |
| `grpc-go-v1.85.0-keepalive-max-age.txt` | grpc-go v1.85.0 `keepalive/keepalive.go`, `internal/transport/http2_server.go`, `controlbuf.go`, `defaults.go` | `MaxConnectionAge`, `MaxConnectionAgeGrace` and their defaults; drain, then forced close after the grace |
| `k8s-website-virtual-ips.txt` | "Virtual IPs and Service Proxies" | iptables mode picks a backend at random when a client connects; session affinity default `None` |
| `gateway-grpcroute-and-grpc-xds.txt` | Gateway API "GRPCRoute"; gRFC A27; grpc.io blog "Configuring proxyless gRPC…" | a Gateway routes gRPC requests to Services, per-request weights; xDS in the gRPC client through the resolver and LB policies; the term "proxyless gRPC" |
| `grpc-io-deadlines-and-wait-for-ready.txt` | grpc.io "Deadlines" and "Wait-for-Ready" | no default deadline; queued until ready (or a permanent failure); the deadline interrupts the wait |
| `k8s-api-conventions-observedgeneration.txt` | Kubernetes API Conventions | `observedGeneration` |
| `k8s-website-garbage-collection-owners.txt` | "Garbage Collection", "Owners and Dependents" | owner references; objects without owners deleted; background cascading deletion by default |
| `kubernetes-v1.36.7-pod-defaulting-before-admission.txt` | kubernetes v1.36.7 `pkg/apis/core/v1/defaults.go`, `zz_generated.defaults.go`, apiserver `handlers/create.go`, apimachinery `codec_factory.go` and `versioning.go`, `plugin/pkg/admission/limitranger/admission.go`, `pkg/registry/core/rest/storage_core_generic.go`, `pkg/api/legacyscheme/scheme.go` | limits copied to missing requests; the decoder defaults before the create handler runs mutating admission; LimitRanger fills only missing requests |
| `go1.27.4-coverpkg-main-package.txt` | go1.27.4 `cmd/go/internal/load/pkg.go`, `cmd/go/internal/work/action.go`, `exec.go`, `gc.go`, `cmd/compile/internal/coverage/cover.go`, `cmd/compile/internal/base/flag.go`, `runtime/coverage/coverage.go`, `internal/coverage/cfile/hooks.go`, `emit.go` | the early `continue`; the cover action only for a package with a cover mode; `-coveragecfg` only then; the compiler adds the init hook only to a covered `main`; the hook writes the meta-data and prints the `GOCOVERDIR` warning |

## Claims and results

Doc lines are those on branch `kb/t201-cloud` before this change.

| Claim (doc:line) | Source file (excerpt lines) | Result |
|---|---|---|
| `grpc/operations/load-balancing-on-kubernetes-deep-dive.md:68`: with healthy connections nothing calls `ResolveNow`, so the address list stays as at start-up | `grpc-go-v1.85.0-resolvenow-callers.txt`: `clientconn.go` 1371–1372 and 1520–1521, `http2_client.go` 1441–1442, `lazy.go` 134–135, file lists at the end; `grpc-go-v1.85.0-dns-resolver.txt` 219–228 | ✅. Callers outside xDS and grpclb: a connection attempt that fails on every address, a connection that closes or receives a GOAWAY, and the `lazy` policy on a bad resolver state; `pick_first`, `round_robin` and `endpointsharding` have none. Added condition: a channel idle for 30 min (default) rebuilds its resolver on the next call, which looks up again |
| same doc `:77`: the 30 s gap matches the minimum interval; first lookup at t+0, earliest re-resolution after a GOAWAY about t+30 s | `grpc-go-v1.85.0-dns-resolver.txt` 50–52, 219–228, 236–239; `grpc-go-v1.85.0-resolvenow-callers.txt` `clientconn.go` 157–160, 389–421, `stream.go` 303, `http2_client.go` 1441–1442, `clientconn.go` 1520–1521 | ✅ for the earliest time. The exact moment of the re-resolution was still not logged (10 s windows, one run) |
| same doc `:81`: each reconnect is a new TCP connection that kube-proxy may send to any pod, the same one included | `k8s-website-virtual-ips.txt` 98–101, 118–120, 406–409 | ✅ for kube-proxy in iptables mode, the lab's mode, with the default session affinity `None` (the lab's Services set none) |
| same doc `:91`: proxy, mesh, `GRPCRoute`, xDS all balance "per request, by the proxy" with an "extra hop" | `gateway-grpcroute-and-grpc-xds.txt`: GRPCRoute 17–18, 245–258; A27 28–31, 86–91, 224–226; blog 2 | **Corrected.** A Gateway with a `GRPCRoute` routes each gRPC request to Services ✅. gRPC's own xDS support works in the client, through the resolver and LB policies that talk to an xDS server: no proxy and no extra hop, but an xDS server to run. "Sees new pods" for these rows, and the service-mesh case, stay ⚠️ (the pages read do not say how an implementation tracks endpoints) |
| same doc `:101`: long streams with `MaxConnectionAge` are cut after the grace period | `grpc-go-v1.85.0-keepalive-max-age.txt`: `keepalive.go` 74–77, `http2_server.go` 235–236, 1202–1203 and 1248–1257, `controlbuf.go` 274–277 and 982–985, `defaults.go` 37 | ✅ when `MaxConnectionAgeGrace` is set. Added: its default is infinity, so with no grace set the server never forces the close. Streams still not run |
| `grpc/reliability/deadlines-cancellation-retries-deep-dive.md:155`: wait-for-ready without a deadline queues forever while the server is down | `grpc-io-deadlines-and-wait-for-ready.txt`: deadlines 25–26; wait-for-ready 12–17, 49 | ✅ with its conditions: the call stays queued until the channel is ready or fails permanently, and gRPC sets no deadline by default; the client can still cancel it. Not run |
| `kubernetes/architecture/custom-resources-operators-and-webhooks-deep-dive.md:83`: `observedGeneration` equal to `generation` means the controller has seen the latest spec | `k8s-api-conventions-observedgeneration.txt` 446–448, 530–533 | ✅ |
| same doc `:85`: garbage collection follows owner references | `k8s-website-garbage-collection-owners.txt` 25–29, 60–63, 100–105; owners-dependents 24–28 | ✅ |
| `kubernetes/configuration/configmaps-quotas-and-limitranges-deep-dive.md:98`: the copy is API defaulting, which runs before admission, so the LimitRanger found a request already set | `kubernetes-v1.36.7-pod-defaulting-before-admission.txt`: `defaults.go` 164–180, `zz_generated.defaults.go` 207–208, `create.go` 125–127 and 202–209, `codec_factory.go` 287–292, `versioning.go` 40 and 167–171, `storage_core_generic.go` 74, `scheme.go` 33, `admission.go` 111–112, 252–258, 478–480 | ✅. Not excerpted: the apiserver installer step that copies the group's `NegotiatedSerializer` into the handler scope, and the registration of the core v1 defaulters in the legacy scheme |
| `go/tooling/integration-test-coverage-deep-dive.md:61`: the early skip in `SelectCoverPackages` causes the empty directory | `go1.27.4-coverpkg-main-package.txt`: `pkg.go` 3583–3585 and 3629–3631; `action.go` 714; `exec.go` 711, 2106, 2126; `gc.go` 115–116; `flag.go` 141, 561; `cover.go` 42–43, 120–121; `coverage.go` 14–17; `hooks.go` 28–37; `emit.go` 133–136 | ✅. An unmatched `main` gets no cover mode, so no cover action, no `-coveragecfg`, and no compiler call to `initHook`. Nothing then writes the meta-data or registers the counter exit hook, and the only `GOCOVERDIR not set` warning sits on that path. The `regonly` branch for `main` cannot run, because `haveMatch` is always true after the `continue` |
