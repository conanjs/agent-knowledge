#!/bin/sh
# Run from this folder on a machine with Docker. Builds the image once, then runs the lab twice:
#   default-seccomp:     Docker's default system-call filter, plus the right to trace (SYS_PTRACE)
#   seccomp-unconfined:  no system-call filter (Docker's default filter blocks the io_uring system calls)
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
docker build -q -t poll-backends-lab:node-24.22.1 "$HERE"
docker run --rm --cap-add SYS_PTRACE \
  -v "$HERE":/lab -v "$HERE/../callback-path-lab":/cpl:ro -v "$HERE/../ticks-lab":/tl:ro poll-backends-lab:node-24.22.1 sh /lab/inside-linux.sh default-seccomp
docker run --rm --security-opt seccomp=unconfined \
  -v "$HERE":/lab -v "$HERE/../callback-path-lab":/cpl:ro -v "$HERE/../ticks-lab":/tl:ro poll-backends-lab:node-24.22.1 sh /lab/inside-linux.sh seccomp-unconfined
