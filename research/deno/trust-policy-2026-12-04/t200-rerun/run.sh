#!/bin/sh
# T-200 L5 re-run, case D4 (Git Bash on Windows 11, Docker Desktop).
# Only the local denoland/deno:alpine-2.9.8 image; --network none.
# Usage, from this folder: sh run.sh smoke|d4   (each writes out/<stage>.txt)
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"
IMG=denoland/deno:alpine-2.9.8
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
case "$1" in
smoke)
  run docker image inspect $IMG --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}}'
  run docker run --rm --name t200-l5-d4smoke --network none $IMG --version
  ;;
d4)
  docker run --rm --name t200-l5-d4 --network none -e NO_COLOR=1 -v "$(pwd -W 2>/dev/null || pwd):/w" -w /w --entrypoint sh $IMG d4-steps.sh
  echo "[docker run exit $?]"
  ;;
*) echo "usage: sh run.sh smoke|d4"; exit 2;;
esac
