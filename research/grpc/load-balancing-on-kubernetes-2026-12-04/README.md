# Lab: gRPC load balancing and name resolution on Kubernetes (T-135)

Run on 2026-12-04 (local, UTC+7; 2026-12-03 21:42 to 21:51 UTC) on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64), host `kubectl` v1.36.1, against the `d1-k3s` cluster described in `../../kubernetes/configmaps-quotas-and-limitranges-2026-12-04/README.md` (`rancher/k3s:v1.36.7-k3s1@sha256:554a006738a9a290295ac4bcd3c14ec850e75da3bec7b112da4131d5f9ab202f`, Kubernetes v1.36.7+k3s1, one node, flannel, kube-proxy in iptables mode, CoreDNS 1.15.0 at 10.43.0.10). The kubeconfig is a copy in `cache/kubeconfig` (git-ignored).

## Versions and downloads

grpc-go v1.85.0 and protobuf v1.36.12 on go1.27.4 (`go.mod`, `go.sum`), the same modules as the T-134 lab, served from the `d1-gomod` Docker volume: **no new download**. The image `d1-grpc:lab` is built locally `FROM scratch` with the two static binaries (50,659,431 bytes) and imported into k3s with `docker save d1-grpc:lab | docker exec -i d1-k3s ctr -n k8s.io images import -`.

## Files

- `cmd/server/main.go`: `grpc.testing.TestService`; `UnaryCall` answers with the pod name. `MAX_CONN_AGE` (for example `10s`) sets `keepalive.ServerParameters{MaxConnectionAge, MaxConnectionAgeGrace: 5s}`.
- `cmd/client/main.go`: one channel to `-target` with `{"loadBalancingConfig": [{"<lb>": {}}]}` as its default service config; makes `-n` calls, or calls every 50 ms for `-duration`, and prints the calls each pod answered per 10 s window and in total.
- `Dockerfile`, `manifests/10-grpc-echo.yaml` (namespace `grpclab`, Deployment `grpc-echo` with 3 replicas, ClusterIP Service `grpc-echo`, headless Service `grpc-echo-headless`).
- `run.sh`: `smoke`, `all`, `scale`; every client runs in its own pod; one file per case in `out/`.
- `sources.md`: the pages and source files read.

## Commands

```sh
MSYS_NO_PATHCONV=1 docker run --rm -v d1-gomod:/go/pkg/mod -v "$(cygpath -w "$PWD"):/lab" -w /lab -e CGO_ENABLED=0 golang:1.27.4 \
  sh -c 'go mod init example.com/t135lab; go get google.golang.org/grpc@v1.85.0 && go mod tidy && mkdir -p cache/bin && go build -o cache/bin/ ./cmd/...'
docker build -t d1-grpc:lab .
docker save d1-grpc:lab | docker exec -i d1-k3s ctr -n k8s.io images import -
bash run.sh smoke
bash run.sh all
bash run.sh scale
```

## Run history

`bash run.sh all` produced `out/10` to `out/14`, `out/21` and `out/23`. In that run, a shell function overwrote a global variable, so the client logs of the two scale tests (`out/20`, `out/22`) went to a wrong path and were lost. After making the variables `local`, `bash run.sh scale` re-ran both scale tests (and `out/21`), starting again from 3 replicas without `MAX_CONN_AGE`.

## Outputs (`out/`)

| File | Case | Result |
|---|---|---|
| `00-smoke.txt` | 3 replicas, two Services, 3 calls | 3 pods Ready; ClusterIP 10.43.229.54; headless `None`; all 3 calls to one pod |
| `10-clusterip-pick-first.txt` | ClusterIP, `pick_first`, 300 calls | `pods=1`: 300 to one pod |
| `11-clusterip-round-robin.txt` | ClusterIP, `round_robin`, 300 calls | `pods=1`: 300 to one pod |
| `12-headless-pick-first.txt` | headless `dns:///`, `pick_first` | `pods=1`: 300 to one pod |
| `13-headless-round-robin.txt` | headless `dns:///`, `round_robin` | `pods=3`: 101, 100, 99 |
| `14-dns-records.txt` | `nslookup` of both names against CoreDNS | ClusterIP name → `10.43.229.54`; headless name → the three pod IPs |
| `20-scale-up-no-max-age.txt` | headless `round_robin`, 80 s, scale 3 → 5 at about 12 s | every 10 s window: the same 3 pods (about 65 calls each); the 2 new pods got 0 calls |
| `21-max-age-env.txt` | server log after `MAX_CONN_AGE=10s` | `MAX_CONN_AGE="10s"` on all 3 pods |
| `22-scale-up-max-age-10s.txt` | the same with `MaxConnectionAge` 10 s | windows to t+30 s: 3 pods; from the t+40 s window: 5 pods, about 39 calls each; 0 errors |
| `23-clusterip-pick-first-max-age.txt` | ClusterIP, `pick_first`, 60 s, `MaxConnectionAge` 10 s | still one pod at a time, but the pod changes (windows of 197; 14 + 181; 173 + 23; 195; 196); 3 pods in total; 0 errors |

Not committed: `cache/` (kubeconfig, binaries, fetched pages, run logs).
