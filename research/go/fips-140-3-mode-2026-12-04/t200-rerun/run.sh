#!/usr/bin/env bash
# Host wrapper (Git Bash on Windows). Usage: bash run.sh smoke | main
# Writes out/host-docker-<stage>.txt, out/<stage>.txt (the container's stdout and stderr) and
# out/docker-run-<stage>.txt (the docker run exit status).
set -u
cd "$(dirname "$0")"
stage=$1
{
  echo "date (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "docker server: $(docker version --format '{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}')"
  echo "image: $(docker image inspect golang:1.27.4 --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}} {{.Size}} bytes')"
  echo "running containers (other labs share this machine): $(docker ps --format '{{.Names}}' | tr '\n' ' ')"
} > "out/host-docker-$stage.txt" 2>&1
MSYS_NO_PATHCONV=1 docker run --rm --name "t200-l9-fips-$stage" --network none \
  -v "$(pwd -W):/rerun:ro" golang:1.27.4 sh /rerun/run-g3.sh "$stage" > "out/$stage.txt" 2>&1
echo "docker run exit=$?" > "out/docker-run-$stage.txt"
cat "out/docker-run-$stage.txt"
