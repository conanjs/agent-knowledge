#!/usr/bin/env bash
# T-200 lab L6 (N2) host wrapper, Git Bash on Windows with Docker Desktop.
# Usage: bash run.sh smoke | n2
set -u
cd "$(dirname "$0")"
stage="${1:?usage: run.sh smoke|n2}"
IMAGE=node:24.22.1-bookworm-slim
if [ "$stage" = smoke ]; then
  {
    echo "# host: docker and image"
    echo "date (local): $(date '+%Y-%m-%d %H:%M:%S %z')"
    echo "docker server: $(docker version --format '{{.Server.Version}}')"
    docker image inspect "$IMAGE" --format 'image {{index .RepoTags 0}} | RepoDigests {{json .RepoDigests}} | Id {{.Id}} | {{.Os}}/{{.Architecture}}'
  } > out/host-docker.txt 2>&1
fi
MSYS_NO_PATHCONV=1 docker run --rm --name "t200-l6-$stage" --network none \
  -v "$(pwd -W):/lab" -w /lab "$IMAGE" node run-n2.mjs "$stage" > "out/docker-run-$stage.txt" 2>&1
echo "docker run exit: $?" >> "out/docker-run-$stage.txt"
cat "out/docker-run-$stage.txt"
