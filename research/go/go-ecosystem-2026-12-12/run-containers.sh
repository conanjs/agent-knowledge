#!/usr/bin/env bash
# Container experiments for knowledge/go/runtime/running-go-in-containers.md.
# Runs on the host with the Docker CLI (bash, curl). Builds two images FROM scratch
# out of golang:1.27.4 without pulling anything, runs them under CPU and memory
# limits, stops them with docker stop, and removes every image and container it made.
# Output: out/containers.txt
set -u
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1
LAB="$(pwd -W 2>/dev/null || pwd)"
OUT=out/containers.txt
MIN=golab-minimal:2026-12-12
HARD=golab-hardened:2026-12-12
ms() { echo $(( $(date +%s%N) / 1000000 )); }

exec > >(tr -d '\r' | tee "$OUT") 2>&1
echo "# go-ecosystem-2026-12-12: container experiments"
echo "# command: bash run-containers.sh"
echo "# modules: none (containerlab is standard library only)"
echo "# date: $(date -u +%Y-%m-%d)"
echo "# docker: $(docker version --format 'client {{.Client.Version}}, engine {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}')"
echo "# host: $(docker info --format '{{.OperatingSystem}}, cgroup v{{.CgroupVersion}}, {{.NCPU}} CPUs')"
echo "# builder image: golang:1.27.4 ($(docker run --rm --network none golang:1.27.4 go version))"
echo

echo "## 1. Build: docker build --pull=false --network none --target minimal|hardened"
docker build -q --pull=false --network none --target minimal -t $MIN containerlab >/dev/null
docker build -q --pull=false --network none --target hardened -t $HARD containerlab >/dev/null
echo "binary sizes in the build stage (CGO_ENABLED=0, -trimpath -ldflags='-s -w'):"
docker run --rm --network none -v "$LAB/containerlab":/src -w /src -e CGO_ENABLED=0 golang:1.27.4 sh -c \
  'go build -trimpath -ldflags="-s -w" -o /tmp/app . && go build -trimpath -ldflags="-s -w" -tags timetzdata -o /tmp/app-tz . && wc -c /tmp/app /tmp/app-tz | head -2 && (ldd /tmp/app || true) && go version -m /tmp/app | grep -E "CGO_ENABLED|-tags|^\s+go"'
echo "image sizes (docker image inspect .Size):"
for i in golang:1.27.4 $MIN $HARD; do printf '  %-28s %s bytes\n' "$i" "$(docker image inspect --format '{{.Size}}' $i)"; done
echo "hardened image config: User=$(docker image inspect --format '{{.Config.User}}' $HARD) Entrypoint=$(docker image inspect --format '{{json .Config.Entrypoint}}' $HARD) Cmd=$(docker image inspect --format '{{json .Config.Cmd}}' $HARD)"
echo

echo "## 2. What the process sees: minimal image, no limits"
echo "\$ docker run --rm --network none $MIN info"
docker run --rm --network none $MIN info
echo
echo "## 3. Hardened image (certs, timetzdata, USER 65532), --cpus=2 --memory=256m"
echo "\$ docker run --rm --network none --cpus=2 --memory=256m $HARD info"
docker run --rm --network none --cpus=2 --memory=256m $HARD info
echo

echo "## 4. GOMAXPROCS under different CPU limits (hardened image)"
for args in "" "--cpus=0.5" "--cpus=1" "--cpus=3.5" "--cpus=2 -e GOMAXPROCS=6" "--cpus=2 -e GODEBUG=containermaxprocs=0"; do
  line=$(docker run --rm --network none $args $HARD info | grep -E '^NumCPU|^cpu.max' | tr '\n' ' ')
  printf '  %-42s %s\n' "[${args:-no limit}]" "$line"
done
echo

echo "## 5. GOMAXPROCS follows docker update on a running container"
for env in "" "-e GOMAXPROCS=3"; do
  echo "\$ docker run -d --network none --cpus=4 $env $HARD watch 9; then docker update --cpus=1 at ~2s and --cpus=2.5 at ~5s"
  c=$(docker run -d --network none --cpus=4 $env $HARD watch 9)
  t0=$(ms); sleep 2
  docker update --cpus=1 "$c" >/dev/null; echo "  docker update --cpus=1 sent at +$(( $(ms) - t0 ))ms (host clock, container started at +0)"
  sleep 3
  docker update --cpus=2.5 "$c" >/dev/null; echo "  docker update --cpus=2.5 sent at +$(( $(ms) - t0 ))ms"
  docker wait "$c" >/dev/null
  docker logs "$c" | sed 's/^/  /'
  docker rm "$c" >/dev/null
done
echo

echo "## 6. GOMEMLIMIT and GOGC under --memory=192m --memory-swap=192m (mem <live MiB> <garbage MiB>)"
run_mem() { # name, extra docker args, live, garbage
  c=$(docker run -d --network none --memory=192m --memory-swap=192m $2 $HARD mem $3 $4)
  code=$(docker wait "$c")
  oom=$(docker inspect --format '{{.State.OOMKilled}}' "$c")
  echo "  [$1] exit=$code OOMKilled=$oom"
  docker logs "$c" | sed 's/^/    /'
  docker rm "$c" >/dev/null
}
run_mem "GOGC=100 (default), no GOMEMLIMIT, live 100" "" 100 1500
run_mem "GOMEMLIMIT=172MiB (90%), live 100" "-e GOMEMLIMIT=172MiB" 100 1500
run_mem "GOGC=off GOMEMLIMIT=172MiB, live 100" "-e GOGC=off -e GOMEMLIMIT=172MiB" 100 1500
run_mem "GOGC=off, no GOMEMLIMIT, live 100" "-e GOGC=off" 100 1500
run_mem "GOMEMLIMIT=172MiB, live 180 (live heap near the limit)" "-e GOMEMLIMIT=172MiB" 180 300
echo

echo "## 7. Graceful shutdown: docker stop during a 2 s request (exec-form ENTRYPOINT, PID 1 is the Go binary)"
c=$(docker run -d -p 127.0.0.1:18080:8080 -e SHUTDOWN_GRACE=300ms $HARD)
for i in $(seq 1 30); do [ "$(docker inspect --format '{{.State.Health.Status}}' "$c")" = healthy ] && break; sleep 0.5; done
echo "  health status before stop: $(docker inspect --format '{{.State.Health.Status}}' "$c") (HEALTHCHECK runs /app health)"
( curl -s -o /dev/null -w '  client: /slow -> HTTP %{http_code} after %{time_total}s\n' http://127.0.0.1:18080/slow ) &
sleep 0.5
t0=$(ms); docker stop "$c" >/dev/null; echo "  docker stop (default 10 s grace) returned after $(( $(ms) - t0 ))ms"
wait
echo "  exit code: $(docker inspect --format '{{.State.ExitCode}}' "$c")"
echo "  container log:"; docker logs "$c" | sed 's/^/    /'
docker rm "$c" >/dev/null
echo

echo "## 8. Counter-case: the same binary behind a shell (sh -c '/app serve; echo exited'), docker stop -t 3"
docker run --rm --network none -v "$LAB/containerlab":/src -w /src -e CGO_ENABLED=0 golang:1.27.4 go build -o app .
c=$(docker run -d --network none -v "$LAB/containerlab/app":/app:ro golang:1.27.4 sh -c '/app serve; echo exited')
sleep 1
echo "  PID 1 in the container: $(docker exec "$c" cat /proc/1/cmdline | tr '\0' ' ')"
t0=$(ms); docker stop -t 3 "$c" >/dev/null; echo "  docker stop -t 3 returned after $(( $(ms) - t0 ))ms"
echo "  exit code: $(docker inspect --format '{{.State.ExitCode}}' "$c")"
echo "  container log:"; docker logs "$c" | sed 's/^/    /'
docker rm "$c" >/dev/null
echo "  same, with exec in the shell command (sh -c 'exec /app serve'):"
c=$(docker run -d --network none -v "$LAB/containerlab/app":/app:ro golang:1.27.4 sh -c 'exec /app serve')
sleep 1
echo "  PID 1 in the container: $(docker exec "$c" cat /proc/1/cmdline | tr '\0' ' ')"
t0=$(ms); docker stop -t 3 "$c" >/dev/null; echo "  docker stop -t 3 returned after $(( $(ms) - t0 ))ms"
echo "  exit code: $(docker inspect --format '{{.State.ExitCode}}' "$c")"
docker rm "$c" >/dev/null
rm -f containerlab/app
echo

echo "## 9. Cleanup"
docker rmi $MIN $HARD >/dev/null && echo "  removed $MIN and $HARD"
docker ps -a --filter ancestor=$HARD --format '{{.Names}}' | wc -l | sed 's/^/  containers left from the lab: /'
