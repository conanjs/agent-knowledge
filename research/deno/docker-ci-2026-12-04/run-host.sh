#!/bin/sh
# Host-side Docker lab (Git Bash on Windows 11, Docker Engine 29.9.2, buildx v0.38.1).
# Builds only from the local denoland/deno:alpine-2.9.8 image: --pull=false, --network none.
# Usage: sh run-host.sh > output-host-2026-12-04.txt 2>&1
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
B="docker build --pull=false --network none --progress=plain"

echo "## docker version"; docker version --format 'server {{.Server.Version}}'; docker buildx version; echo
echo "## base image config"; run docker image inspect denoland/deno:alpine-2.9.8 --format '{{json .Config.User}} {{json .Config.Env}} {{json .Config.Entrypoint}} {{json .Config.Cmd}}'
echo "## default user of the base image"; run docker run --rm --network none denoland/deno:alpine-2.9.8 eval 'console.log(Deno.uid(), Deno.gid())'

echo "## entrypoint: subcommand names the entrypoint script knows"
run docker run --rm --network none denoland/deno:alpine-2.9.8 --version
run docker run --rm --network none denoland/deno:alpine-2.9.8 ci --help
run docker run --rm --network none denoland/deno:alpine-2.9.8 deno ci --help

echo "## (a) alpine image with a dependency layer and USER deno"
run $B -f app/Dockerfile.alpine -t deno-lab/app:alpine app
echo "## (a) rebuild after a source-only change: look for CACHED on the deno ci step"
rm -rf ctx2; cp -r app ctx2; sed -i "s/hello: \"docker\"/hello: \"docker $(date +%s)\"/" ctx2/handler.ts
$B -f ctx2/Dockerfile.alpine -t deno-lab/app:alpine-v2 ctx2 2>&1 | grep -E "^#[0-9]+ \[|CACHED|DONE" | head -30; echo
rm -rf ctx2
echo "## (a) run it"
docker rm -f lab-alpine >/dev/null 2>&1
run docker run -d --name lab-alpine --network none deno-lab/app:alpine
i=0; while [ $i -lt 30 ]; do s=$(docker inspect --format '{{.State.Health.Status}}' lab-alpine); [ "$s" = healthy ] && break; sleep 1; i=$((i+1)); done
echo "health status: $s"; echo
run docker exec lab-alpine deno eval 'const r = await fetch("http://localhost:8000/"); console.log(r.status, await r.text())'
run docker exec lab-alpine id
run docker exec lab-alpine sh -c 'ls -ld /app /deno-dir; touch /deno-dir/probe && echo "deno user can write DENO_DIR"'
run docker logs lab-alpine
docker rm -f lab-alpine >/dev/null 2>&1

echo "## (b') scratch runtime stage with the deno binary and glibc copied in"
run $B -f app/Dockerfile.scratch -t deno-lab/app:scratch app
docker rm -f lab-scratch >/dev/null 2>&1
run docker run -d --name lab-scratch --network none deno-lab/app:scratch
sleep 2
run docker exec lab-scratch /bin/deno eval 'const r = await fetch("http://localhost:8000/"); console.log(r.status, await r.text())'
run docker exec lab-scratch sh -c 'echo shell'
run docker logs lab-scratch
docker rm -f lab-scratch >/dev/null 2>&1

echo "## docs' non-root snippet on the official image"
run $B -f app/Dockerfile.docs-adduser -t deno-lab/app:docs-adduser app

echo "## image sizes"
docker image ls --format '{{.Repository}}:{{.Tag}} {{.Size}}' | grep -E "deno-lab/app|denoland/deno:alpine-2.9.8"; echo
for t in alpine scratch; do echo "deno-lab/app:$t $(docker image inspect deno-lab/app:$t --format '{{.Size}}') bytes"; done
echo "denoland/deno:alpine-2.9.8 $(docker image inspect denoland/deno:alpine-2.9.8 --format '{{.Size}}') bytes"; echo

echo "## CI steps inside the container (ci-steps.sh)"
docker run --rm --network none -e NO_COLOR=1 -v "$(pwd -W 2>/dev/null || pwd):/w" -w /w denoland/deno:alpine-2.9.8 sh ci-steps.sh
