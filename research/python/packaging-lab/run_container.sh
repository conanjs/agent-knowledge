#!/bin/sh
# Runs the packaging lab in the python:3.15.2-slim image (linux/amd64).
# Usage, from Git Bash or a POSIX shell:  sh run_container.sh [run]
# Creates a network with two pypiserver containers (A with --disable-fallback,
# B with the default fallback, both with authentication off: -P . -a .), runs
# lab_steps.py in a fresh python container on that network (it also reaches
# PyPI for the tools), writes out/linux-run<N>.txt, then removes what it made.
set -u
RUN=${1:-1}
PY_IMG=python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5
PYPI_IMG=pypiserver/pypiserver@sha256:038126afe344248e83f938c1fd889a064c683322074373636821099a721f1fcf
NET=r1203-b2-t111-net
A=r1203-b2-t111-lnx-pypi-a
B=r1203-b2-t111-lnx-pypi-b
LAB=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)
export MSYS_NO_PATHCONV=1
mkdir -p out
docker rm -f "$A" "$B" >/dev/null 2>&1
docker network rm "$NET" >/dev/null 2>&1
docker network create "$NET" >/dev/null
docker run -d --name "$A" --network "$NET" "$PYPI_IMG" run -P . -a . --disable-fallback /data/packages >/dev/null
docker run -d --name "$B" --network "$NET" "$PYPI_IMG" run -P . -a . /data/packages >/dev/null
docker run --rm --name "r1203-b2-t111-linux-run$RUN" --network "$NET" \
    -v "$LAB:/lab:ro" -v "$LAB/out:/out" "$PY_IMG" \
    python -E -s /lab/lab_steps.py --work /tmp/w --index-a "http://$A:8080" \
    --index-b "http://$B:8080" --out "/out/linux-run$RUN.txt"
echo "lab_steps.py exit $?"
docker rm -f "$A" "$B" >/dev/null
docker network rm "$NET" >/dev/null
