#!/bin/sh
# prelim-one.sh <out-base> <command ...> (area download-browser): one PRELIMINARY timing run, inside the machine-wide lab lock
# (tools/timed.sh), with `uptime` logged before and after the command (taken while holding the lock) in <out-base>.load,
# stdout in <out-base>.out, stderr in <out-base>.err. Phase 2 uses tools/quiet.sh instead (pass.sh).
base=$1; shift
LAB=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$(dirname "$base")"
# Inside a batch that already holds the lock (LAB_LOCK_HELD set by tools/timed.sh), run directly instead of waiting for it.
T="sh $LAB/tools/timed.sh"; [ -n "$LAB_LOCK_HELD" ] && T=""
$T sh -c 'b=$0; echo "before: $(date +%H:%M:%S) $(uptime)" > "$b.load"; "$@" > "$b.out" 2> "$b.err"; rc=$?; echo "after:  $(date +%H:%M:%S) $(uptime) (exit $rc)" >> "$b.load"' "$base" "$@"
