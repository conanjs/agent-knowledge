#!/bin/sh
# cpuprof-case.sh [interval-us]: profiles culprit-target.mjs (a 500 ms block in slowCulprit) with --cpu-prof, then prints the
# top self-time functions of the profile (cpuprofile-top.mjs). Runs with whatever `node` is on PATH (the container's).
# The interval is --cpu-prof-interval in microseconds (default 1000, the documented default).
cd "$(dirname "$0")" || exit 1
iv=${1:-1000}; dir="tmp/prof-$iv-$$"; mkdir -p "$dir"
node --cpu-prof --cpu-prof-dir="$dir" --cpu-prof-interval="$iv" culprit-target.mjs --block=500 --delay=100 --tail=50 || exit $?
node cpuprofile-top.mjs "$dir" --top=5; rc=$?
rm -rf "$dir"; exit $rc
