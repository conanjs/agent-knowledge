#!/usr/bin/env bash
# T-203 permission-model re-run, host wrapper (Git Bash on Windows with Docker Desktop).
# Usage: bash run.sh smoke | grants | npx
set -u
cd "$(dirname "$0")"
stage="${1:?usage: run.sh smoke|grants|npx}"
IMAGE=node:24.22.1-bookworm-slim
mkdir -p out
if [ "$stage" = smoke ]; then
  {
    echo "# host: docker and image"
    echo "date (local): $(date '+%Y-%m-%d %H:%M:%S %z')"
    echo "docker server: $(docker version --format '{{.Server.Version}}')"
    docker image inspect "$IMAGE" --format 'image {{index .RepoTags 0}} | RepoDigests {{json .RepoDigests}} | Id {{.Id}} | {{.Os}}/{{.Architecture}} | Size {{.Size}} bytes'
  } > out/host-docker.txt 2>&1
fi
# The lab folder (parent of this one) is mounted, so the driver can read ../cases.
MSYS_NO_PATHCONV=1 docker run --rm --name "t203j-perm-$stage" --network none \
  -v "$(cd .. && pwd -W):/lab" -w /lab/t203-rerun "$IMAGE" node run-t203.mjs "$stage" --work /tmp/work > "out/docker-run-$stage.txt" 2>&1
echo "docker run exit: $?" >> "out/docker-run-$stage.txt"
cat "out/docker-run-$stage.txt"
