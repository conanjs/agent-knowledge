#!/bin/sh
# T-200 L5 re-run, cases D1-D3 (Git Bash on Windows 11, Docker Desktop).
# Only the local denoland/deno:alpine-2.9.8 image; --network none; builds with --pull=false.
# Usage, from this folder: sh run.sh smoke|d1|d2|d3   (each writes out/<stage>.txt)
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"
IMG=denoland/deno:alpine-2.9.8
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
stage=$1
case "$stage" in
smoke)
  echo "## docker"; docker version --format 'server {{.Server.Version}}'; echo
  run docker image inspect $IMG --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}} {{.Size}}'
  run docker run --rm --name t200-l5-smoke --network none $IMG --version
  ;;
d1)
  echo "## D1: Alpine release and /bin/deno size inside $IMG"
  run docker run --rm --name t200-l5-d1 --network none --entrypoint sh $IMG -c 'cat /etc/alpine-release; uname -m; stat -c "%s bytes, %F, %n" /bin/deno; readlink -f /bin/deno; stat -L -c "%s bytes (followed), %n" /bin/deno; ls -l /bin/deno; deno --version'
  ;;
d2)
  echo "## D2: the docs' HEALTHCHECK (app500/Dockerfile.alpine, unchanged) against a /health that answers 500"
  run docker build --pull=false --network none --progress=plain -f app500/Dockerfile.alpine -t t200-l5-health:local app500
  run docker image inspect t200-l5-health:local --format '{{json .Config.Healthcheck}}'
  docker rm -f t200-l5-d2 t200-l5-d2b >/dev/null 2>&1
  echo "## D2a: run with the image's own HEALTHCHECK (interval 5s, timeout 3s, default retries 3)"
  run docker run -d --name t200-l5-d2 --network none t200-l5-health:local
  i=0; while [ $i -lt 60 ]; do n=$(docker inspect --format '{{len .State.Health.Log}}' t200-l5-d2); [ "$n" -ge 5 ] && break; sleep 1; i=$((i+1)); done
  echo "health log entries after polling: $n"; echo
  run docker exec t200-l5-d2 deno eval 'const r = await fetch("http://localhost:8000/health"); console.log(r.status, await r.text())'
  run docker inspect --format '{{.State.Health.Status}} failingStreak={{.State.Health.FailingStreak}}' t200-l5-d2
  run docker inspect --format '{{range .State.Health.Log}}exit={{.ExitCode}} output={{printf "%q" .Output}}{{println}}{{end}}' t200-l5-d2
  run docker logs t200-l5-d2
  docker rm -f t200-l5-d2 >/dev/null 2>&1
  echo "## D2b: contrast, same image, a health command that also checks the status (r.ok); interval 2s, retries 3"
  run docker run -d --name t200-l5-d2b --network none --health-interval 2s --health-timeout 3s --health-retries 3 --health-cmd "deno eval \"const r = await fetch('http://localhost:8000/health'); if (!r.ok) Deno.exit(1);\"" t200-l5-health:local
  i=0; while [ $i -lt 60 ]; do s=$(docker inspect --format '{{.State.Health.Status}}' t200-l5-d2b); [ "$s" = unhealthy ] && break; sleep 1; i=$((i+1)); done
  run docker inspect --format '{{.State.Health.Status}} failingStreak={{.State.Health.FailingStreak}}' t200-l5-d2b
  run docker inspect --format '{{range .State.Health.Log}}exit={{.ExitCode}} output={{printf "%q" .Output}}{{println}}{{end}}' t200-l5-d2b
  docker rm -f t200-l5-d2b >/dev/null 2>&1
  ;;
d3)
  echo "## D3: deno fmt --check after the coverage step, with and without cov/ excluded (d3-steps.sh in the container)"
  docker run --rm --name t200-l5-d3 --network none -e NO_COLOR=1 -v "$(cd .. && (pwd -W 2>/dev/null || pwd)):/w" -w /w --entrypoint sh $IMG t200-rerun/d3-steps.sh
  echo "[docker run exit $?]"
  ;;
*) echo "usage: sh run.sh smoke|d1|d2|d3"; exit 2;;
esac
