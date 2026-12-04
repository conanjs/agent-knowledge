#!/usr/bin/env bash
# T-203 require(esm) re-run, host wrapper (Git Bash on Windows with Docker Desktop).
# Usage: bash run.sh pull     -> pulls the two older images by tag and digest, records them in out/host-docker.txt
#        bash run.sh smoke    -> node -v in each image, out/smoke.txt
#        bash run.sh main     -> the three cases in each image, out/<label>/results.txt
set -u
cd "$(dirname "$0")"
stage="${1:?usage: run.sh pull|smoke|main}"
# label  image (tag@digest of the linux/amd64 manifest)
IMAGES=(
  "linux-18.20.8 node:18.20.8-bookworm-slim@sha256:fc3faf127a182135fd956e68d570b1932a758f8008866d8dd6e131cf89de9605"
  "linux-20.18.3 node:20.18.3-bookworm-slim@sha256:01693d1c09e64d6117b33b9c88ee1b48249d256eb857112f836fa124272fbbdb"
  "linux-24.22.1 node:24.22.1-bookworm-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c"
)
mkdir -p out
case "$stage" in
  pull)
    {
      echo "# host: docker and images"
      echo "date (local): $(date '+%Y-%m-%d %H:%M:%S %z')"
      echo "docker server: $(docker version --format '{{.Server.Version}}')"
      for t in 18.20.8-bookworm-slim 20.18.3-bookworm-slim; do
        echo "## pull node:$t"
        docker pull "node:$t" 2>&1
        echo "docker pull exit: $?"
      done
      for t in 18.20.8-bookworm-slim 20.18.3-bookworm-slim 24.22.1-bookworm-slim; do
        docker image inspect "node:$t" --format 'image {{index .RepoTags 0}} | RepoDigests {{json .RepoDigests}} | Id {{.Id}} | {{.Os}}/{{.Architecture}} | Size {{.Size}} bytes'
      done
    } > out/host-docker.txt 2>&1
    cat out/host-docker.txt
    ;;
  smoke)
    : > out/smoke.txt
    for row in "${IMAGES[@]}"; do
      set -- $row
      echo "## $1 ($2)" >> out/smoke.txt
      MSYS_NO_PATHCONV=1 docker run --rm --name "t203j-esm-smoke" --network none "$2" node -p 'process.version + " " + process.platform + " " + process.arch' >> out/smoke.txt 2>&1
      echo "docker run exit: $?" >> out/smoke.txt
    done
    cat out/smoke.txt
    ;;
  main)
    for row in "${IMAGES[@]}"; do
      set -- $row
      mkdir -p "out/$1"
      MSYS_NO_PATHCONV=1 docker run --rm --name "t203j-esm-$1" --network none \
        -v "$(cd .. && pwd -W):/lab" -w /lab/t203-rerun "$2" node run-t203.mjs "$1" --work /tmp/work > "out/$1/docker-run.txt" 2>&1
      echo "docker run exit: $?" >> "out/$1/docker-run.txt"
      cat "out/$1/docker-run.txt"
    done
    ;;
  *) echo "unknown stage $stage"; exit 2 ;;
esac
