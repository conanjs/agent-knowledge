#!/bin/sh
# Host driver (Git Bash on Windows, Docker Desktop). Usage: sh run-gc.sh smoke | main | main-200
# smoke: G1 then ZGC, 20 s each, into out/smoke/ (proves the parsing; not results).
# main:  3 repeats x (G1, ZGC) alternating, 60 s each, into out/main/ (only on a quiet machine).
# main-200: the same at 200 MB/s (second configuration: half the allocation rate, same live set), into out/main-200/.
# Every container: --cpus=2 --memory=2g --memory-swap=2g, named j2-gc-<run>, removed by --rm.
set -u
cd "$(dirname "$0")"
MODE=${1:?smoke or main}
LAB=$(pwd -W 2>/dev/null || pwd)
one() { # one <run-name> <G1|ZGC> <seconds> [alloc MB/s]
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) start $1"
  MSYS_NO_PATHCONV=1 docker run --rm --name "j2-gc-$1" --cpus=2 --memory=2g --memory-swap=2g \
    -v "$LAB:/lab" eclipse-temurin:25-jdk sh /lab/in-container.sh "out/$MODE/$1" "$2" "$3" ${4:-}
  rc=$?
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) end $1 exit=$rc"
}
mkdir -p "out/$MODE"
{
  echo "mode=$MODE host=$(uname -s) date=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "docker ps before (must be empty for main):"
  docker ps --format '{{.Names}} {{.Image}}'
  docker version --format 'docker client {{.Client.Version}} server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'
  docker image inspect eclipse-temurin:25-jdk --format 'image {{.Id}} {{.RepoDigests}}'
} > "out/$MODE/host.txt" 2>&1
case $MODE in
  smoke)
    one smoke-g1 G1 20; one smoke-zgc ZGC 20 ;;
  main)
    if [ -n "$(docker ps -q)" ]; then echo "docker ps is not empty: stop" | tee -a "out/$MODE/host.txt"; exit 1; fi
    for r in 1 2 3; do one "r$r-g1" G1 60; one "r$r-zgc" ZGC 60; done ;;
  main-200)
    if [ -n "$(docker ps -q)" ]; then echo "docker ps is not empty: stop" | tee -a "out/$MODE/host.txt"; exit 1; fi
    for r in 1 2 3; do one "r$r-g1" G1 60 200; one "r$r-zgc" ZGC 60 200; done ;;
  *) echo "unknown mode $MODE"; exit 2 ;;
esac > "out/$MODE/driver.txt" 2>&1
PY=${PY:-/c/Users/doqua/.pyenv/pyenv-win/versions/3.13.0/python.exe}
"$PY" -I parse_gc.py "out/$MODE" > "out/$MODE/summary.md" 2>&1
echo "summary: out/$MODE/summary.md"
