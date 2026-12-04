#!/bin/sh
# T-200 lab L5-dl, case D9 (Git Bash on Windows 11, Docker Desktop), image denoland/deno:alpine-2.9.8 (local).
# d9run/ is a copy of ../c4b. Stage d9net is the only one with network: `deno install` fetches lodash-es
# (the package c4b maps) into the Docker volume t200-deno-d9-denodir and writes d9run/deno.lock.
# Stage d9 re-runs the c4b case with --network none on that volume, then a control with an empty DENO_DIR.
# Usage, from this folder: sh run.sh smoke|d9net|d9   (each writes out/<stage>.txt)
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"
IMG=denoland/deno:alpine-2.9.8
VOL=t200-deno-d9-denodir
W="$(pwd -W 2>/dev/null || pwd)"
run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
case "$1" in
smoke)
  run docker image inspect $IMG --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}}'
  run docker run --rm --name t200-deno-d9smoke --network none $IMG --version
  run docker volume create $VOL
  run docker run --rm --name t200-deno-d9smoke --network none -v $VOL:/deno-dir --entrypoint sh $IMG -c 'ls -A /deno-dir; echo "files: $(find /deno-dir -type f | wc -l)"'
  ;;
d9net)
  echo "## D9 step 1, WITH network: deno install in d9run/ (copy of ../c4b), DENO_DIR on volume $VOL"
  run cat d9run/deno.json
  run docker run --rm --name t200-deno-d9net -e NO_COLOR=1 -v $VOL:/deno-dir -v "$W:/w" -w /w/d9run $IMG install -L info
  run cat d9run/deno.lock
  run docker run --rm --name t200-deno-d9net --network none -v $VOL:/deno-dir --entrypoint sh $IMG -c 'find /deno-dir -path "*npm*" -maxdepth 4 | sort; echo; du -sb /deno-dir/npm/registry.npmjs.org/lodash-es/*/ 2>/dev/null; ls /deno-dir/npm/registry.npmjs.org/lodash-es/; grep -o "\"version\": *\"[^\"]*\"" /deno-dir/npm/registry.npmjs.org/lodash-es/*/package.json'
  ;;
d9)
  echo "## D9 step 2, --network none: the c4b case of ../run.sh, on the populated DENO_DIR"
  docker run --rm --name t200-deno-d9 --network none -e NO_COLOR=1 -v $VOL:/deno-dir -v "$W:/w" -w /w/d9run --entrypoint sh $IMG -c '
    run() { echo "\$ $*"; "$@" 2>&1; echo "[exit $?]"; echo; }
    echo "GEN_SRC=import _ from \"lodash-es\"; export default _;"
    GEN_SRC="import _ from \"lodash-es\"; export default _;" run deno run --allow-env --import ./loader.mjs main.mjs
    echo "GEN_SRC=import { chunk } from \"lodash-es\"; console.log(JSON.stringify(chunk([1, 2, 3, 4], 2))); export const ok = true;"
    GEN_SRC="import { chunk } from \"lodash-es\"; console.log(JSON.stringify(chunk([1, 2, 3, 4], 2))); export const ok = true;" run deno run --allow-env --import ./loader.mjs main.mjs'
  echo "[docker run exit $?]"; echo
  echo "## D9 control, --network none: the same first command with an empty DENO_DIR (no volume), deno.lock kept"
  docker run --rm --name t200-deno-d9c --network none -e NO_COLOR=1 -v "$W:/w" -w /w/d9run --entrypoint sh $IMG -c '
    echo "\$ ls -A \$DENO_DIR"; ls -A "$DENO_DIR"; echo
    GEN_SRC="import _ from \"lodash-es\"; export default _;" deno run --allow-env --import ./loader.mjs main.mjs 2>&1; echo "[exit $?]"'
  echo "[docker run exit $?]"; echo
  ;;
*) echo "usage: sh run.sh smoke|d9net|d9"; exit 2;;
esac
