#!/bin/sh
# T-200 L5 re-run, case D5 (Git Bash on Windows 11, Docker Desktop).
# Only the local denoland/deno:alpine-2.9.8 image; --network none.
# Usage, from this folder: sh run.sh smoke|d5   (each writes out/<stage>.txt)
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"
IMG=denoland/deno:alpine-2.9.8
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
case "$1" in
smoke)
  run docker image inspect $IMG --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}}'
  run docker run --rm --name t200-l5-d5smoke --network none $IMG --version
  echo '$ deno run --help | grep -n -i -B1 -A3 loader'
  docker run --rm --name t200-l5-d5smoke2 --network none $IMG deno run --help 2>&1 | grep -n -i -B1 -A3 loader; echo "[grep exit $?]"; echo
  echo '$ deno --help | grep -n -i loader'
  docker run --rm --name t200-l5-d5smoke3 --network none $IMG deno --help 2>&1 | grep -n -i loader; echo "[grep exit $?]"; echo
  run docker run --rm --name t200-l5-d5smoke4 --network none $IMG deno run --experimental-loader
  ;;
d5)
  docker run --rm --name t200-l5-d5 --network none -e NO_COLOR=1 -v "$(pwd -W 2>/dev/null || pwd):/w" -w /w --entrypoint sh $IMG d5-steps.sh
  echo "[docker run exit $?]"
  ;;
*) echo "usage: sh run.sh smoke|d5"; exit 2;;
esac
