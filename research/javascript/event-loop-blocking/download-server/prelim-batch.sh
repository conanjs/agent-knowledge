#!/bin/sh
# prelim-batch.sh "<case-name> <runtime> <client args…>" …: Phase 1 preliminary runs. Run it through tools/timed.sh, so the
# whole batch holds the lab lock (keep a batch under about 60 s). For each case it writes, in download-server/prelim/:
#   <case-name>.out  the client's result line and the pinger's line,   <case-name>.err  stderr,
#   <case-name>.load `uptime` before and after the case.
# PRELIM_DIR=<dir> writes elsewhere (functional smoke checks).
# Example: sh tools/timed.sh sh download-server/prelim-batch.sh "node-calib-1 node variant=calib"
D=$(cd "$(dirname "$0")" && pwd)
O=${PRELIM_DIR:-$D/prelim}
mkdir -p "$O"
for spec in "$@"; do
  set -- $spec
  name=$1; shift
  echo "before: $(date +%H:%M:%S) $(uptime)" > "$O/$name.load"
  sh "$D/dl.sh" "$@" > "$O/$name.out" 2> "$O/$name.err"; rc=$?
  echo "after:  $(date +%H:%M:%S) $(uptime) (exit $rc)" >> "$O/$name.load"
done
