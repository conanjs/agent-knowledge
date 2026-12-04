#!/usr/bin/env bash
# Host wrapper (Git Bash on Windows). Usage: bash run.sh smoke | main | src
# smoke, main: write out/host-docker-<stage>.txt, out/<stage>.txt (the container's stdout and
# stderr) and out/docker-run-<stage>.txt (the docker run exit status); main also copies the
# raw go vet outputs and action graphs to out/vet/.
# src: saves the vet action of the image's cmd/go source to out/exec-go-vet-src.txt.
set -u
cd "$(dirname "$0")"
stage=$1
case "$stage" in
  smoke|main) ;;
  src)
    MSYS_NO_PATHCONV=1 docker run --rm --name t200-l9-vet-src --network none golang:1.27.4 sh -c 'echo "== /usr/local/go/src/cmd/go/internal/work/exec.go lines 1327-1475, with line numbers (golang:1.27.4 image)"; go version; awk "NR>=1327 && NR<=1475 {printf \"%d\t%s\n\", NR, \$0}" /usr/local/go/src/cmd/go/internal/work/exec.go' > out/exec-go-vet-src.txt 2>&1
    echo "docker run exit=$?"; exit 0 ;;
  *) echo "usage: bash run.sh smoke | main | src"; exit 2 ;;
esac
{
  echo "date (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "docker server: $(docker version --format '{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}')"
  echo "image: $(docker image inspect golang:1.27.4 --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}} {{.Size}} bytes')"
  echo "volume: $(docker volume inspect c2-gomodcache --format '{{.Name}} created {{.CreatedAt}}')"
} > "out/host-docker-$stage.txt" 2>&1
mkdir -p out/vet
MSYS_NO_PATHCONV=1 docker run --rm --name "t200-l9-vet-$stage" --network none \
  -v c2-gomodcache:/go/pkg/mod:ro -v "$(cd .. && pwd -W):/lab:ro" -v "$(pwd -W)/out/vet:/vetout" \
  golang:1.27.4 sh /lab/t200-rerun/run-g4.sh "$stage" > "out/$stage.txt" 2>&1
echo "docker run exit=$?" > "out/docker-run-$stage.txt"
cat "out/docker-run-$stage.txt"
