# Go ecosystem lab: gRPC, OpenTelemetry and containers (2026-12-12, follow-ups 2026-12-13)

Evidence for three docs:
`knowledge/go/ecosystem/grpc-and-protobuf-services.md`,
`knowledge/go/ecosystem/opentelemetry-tracing.md` and
`knowledge/go/runtime/running-go-in-containers.md`.

## Versions

| Item | Version |
|---|---|
| Go, image | `golang:1.27.4` (go1.27.4 linux/amd64), already pulled; nothing else pulled on 2026-12-12 |
| Distroless (pulled 2026-12-13, linux/amd64) | `gcr.io/distroless/static-debian13:latest` `sha256:4c2cd1dee442c9a99924a378c7c126fac8fef14771579ef567c3f2bdd7a5122a` (6,653,912 bytes), `gcr.io/distroless/static-debian13:nonroot` `sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5` (6,653,928 bytes); the tag the distroless README names for Go on 2026-12-13. Also pulled on 2026-12-13 for the `:debug` follow-up: `gcr.io/distroless/static-debian13:debug` `sha256:a97e59debfbb00f104068c1de7d9c6d4163abc117d437d97797ba31b14e9ce9f` (8,590,561 bytes) and `gcr.io/distroless/static-debian13:debug-nonroot` `sha256:3e7f48d714a3298b4df1a69fbc8809dd6fadd16c306838862fffc2895b168158` (8,590,577 bytes) |
| Docker | client and engine 29.9.2, Docker Desktop, WSL 2 kernel, cgroup v2, 12 CPUs |
| Tools (`go install`, into `.cache/bin`) | `google.golang.org/protobuf/cmd/protoc-gen-go@v1.36.12`, `google.golang.org/grpc/cmd/protoc-gen-go-grpc@v1.6.2`, `github.com/bufbuild/buf/cmd/buf@v1.76.0` |
| Modules (`go.mod`, `go.sum`) | `google.golang.org/grpc` v1.86.0, `google.golang.org/protobuf` v1.36.12, `google.golang.org/genproto/googleapis/rpc` v0.0.0-20261208174415-ec42e8b014cb, `go.opentelemetry.io/otel`, `otel/sdk`, `otel/trace`, `otel/exporters/stdout/stdouttrace` v1.48.0, `go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp` and `…/google.golang.org/grpc/otelgrpc` v0.73.0 |

## Layout

- `proto/greet/v1/greet.proto`, `buf.yaml`, `buf.gen.yaml` (local plugins only) → `gen/greet/v1/*.pb.go` (generated, committed).
- `badproto/` — a contract that breaks buf's `STANDARD` lint rules on purpose.
- `vetcheck/` — copies a generated message by value so that `go vet` reports it.
- `cmd/grpclab/` — gRPC server and client over `bufconn`: interceptors, metadata, deadline, cancel, status details, streams, health, `GracefulStop` versus `Stop`.
- `cmd/otellab/` — OpenTelemetry: defaults, resource merge, `otelhttp` and `otelgrpc` hops with and without a propagator, `slog` with `trace_id`/`span_id`, span status and limits, sampling, lost context, batch export and flush, stdout exporter.
- `cmd/kalab/` (2026-12-13) — gRPC keepalive over real TCP on 127.0.0.1: one scenario per process (`strikes`, `mintime`, `compliant`, `nostream`, `idle`, `age`); a wrapper around the server's `net.Conn` prints every HTTP/2 PING and GOAWAY frame, and the client prints its connectivity states.
- `containerlab/` — a stdlib-only service (`info`, `serve`, `health`, `watch`, `mem` modes) and a multi-stage `Dockerfile` with two `FROM scratch` targets and, since 2026-12-13, four distroless targets (`distroless`, `distroless-nonroot`, `distroless-debug`, `distroless-debug-nonroot`, base images pinned by digest; the two `-debug` targets add a busybox shell and are for debugging only).
- `.cache/` (git-ignored) — module cache, build cache and tool binaries.

## Reproduce (from this folder, Git Bash or any POSIX shell; `$LAB` is this folder's absolute path)

1. Network step, module proxy only (`proxy.golang.org`, `sum.golang.org`): install the pinned tools, generate, resolve modules.
   ```console
   docker run --rm -v "$LAB":/lab golang:1.27.4 sh /lab/setup.sh
   docker run --rm -v "$LAB":/lab -w /lab -e GOMODCACHE=/lab/.cache/gomod -e GOCACHE=/lab/.cache/gobuild golang:1.27.4 go mod tidy
   ```
   The module cache must sit in a folder that starts with `.` (`.cache/`): a folder named `cache` inside the module is scanned by `go mod tidy`.
2. Offline step: lint, generate, vet, run (writes `out/codegen.txt`, `out/grpc.txt`, `out/otel.txt`).
   ```console
   docker run --rm --network none -v "$LAB":/lab golang:1.27.4 sh /lab/run.sh
   ```
   `out/grpc-repeat.txt` holds five more runs of `cmd/grpclab` (deadline, cancel and stop lines), made with the command in its header, run under the same `docker run --network none` and environment (`GOMODCACHE`, `GOCACHE`, `GOPROXY=off`) as `run.sh`.
3. Containers (writes `out/containers.txt`; builds with `--pull=false --network none`, uses a published port only for the shutdown test, removes its images and containers at the end):
   ```console
   bash run-containers.sh
   ```

4. Follow-up, 2026-12-13: distroless (writes `out/distroless.txt`). Network step, done once: `docker pull gcr.io/distroless/static-debian13:latest` and `docker pull gcr.io/distroless/static-debian13:nonroot` (digests above). Then, with no further network (`--pull=false --network none` builds, `--network none` runs; removes the four `golab-*:2026-12-13` images it built and keeps the pulled bases):
   ```console
   bash run-distroless.sh
   ```
5. Follow-up, 2026-12-13: gRPC keepalive (writes `out/keepalive.txt` and `out/keepalive-grpclog.txt`, about 2 minutes with the build; needs the module cache from step 1, or only the modules: `docker run --rm -v "$LAB":/lab -w /lab -e GOMODCACHE=/lab/.cache/gomod -e GOCACHE=/lab/.cache/gobuild golang:1.27.4 go mod download`, which is how the 2026-12-13 run got them; no new module was added):
   ```console
   docker run --rm --network none -v "$LAB":/lab golang:1.27.4 sh /lab/run-keepalive.sh
   ```
   `--network none` still leaves the container a loopback interface, so the scenarios use real TCP on 127.0.0.1, not `bufconn`.
6. Follow-up, 2026-12-13: distroless `:debug` (writes `out/distroless-debug.txt`). Network step, done once: `docker pull gcr.io/distroless/static-debian13:debug` and `docker pull gcr.io/distroless/static-debian13:debug-nonroot` (digests above; `:latest` and `:nonroot` from step 4 are needed too). Then, with no further network (`--pull=false --network none` builds, `--network none` runs; removes the four `golab-distroless*:2026-12-13` images it built and keeps the pulled bases):
   ```console
   bash run-distroless-debug.sh
   ```

Every output file starts with a header naming the command, the Go version, the module versions and the date. Paths on the host are not recorded.
