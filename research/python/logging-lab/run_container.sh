#!/bin/sh
# Runs the lab scripts in the python:3.15.2-slim image (linux/amd64), the
# default build only. Usage, from this folder:  sh run_container.sh [run]
# Each script runs in a fresh container with no network; outputs go to out/.
set -u
RUN=${1:-1}
IMG=python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5
LAB=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)
mkdir -p out
run() {   # run <output name> <python arguments...>
    name=$1; shift
    MSYS_NO_PATHCONV=1 docker run --rm --name "r1203-r1-t112-$name" --network none \
        -v "$LAB:/lab:ro" "$IMG" \
        sh -c 'cp -r /lab /tmp/w && cd /tmp/w && python -E -s "$@"; echo "exit code $?"' \
        sh "$@" > "out/linux-$name-run$RUN.txt" 2>&1
    echo "$name: $(tail -n 1 "out/linux-$name-run$RUN.txt")"
}
run queue lab_queue.py
run context lab_context.py
run json lab_json.py
run library lab_library.py
run rotation lab_rotation.py
run pool-forkserver lab_processpool.py default manager
run pool-spawn lab_processpool.py spawn manager
run pool-fork lab_processpool.py fork manager
run pool-fork-mp-warn -W default::DeprecationWarning lab_processpool.py fork mp
