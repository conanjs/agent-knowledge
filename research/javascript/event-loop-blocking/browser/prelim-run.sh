#!/bin/sh
# prelim-run.sh <name> <command ...> (W3, Phase 1 only): runs one preliminary timing command under the lab lock (lock-run.sh: the lock of tools/timed.sh, polled faster)
# and writes browser/prelim/<name>.out, .err, .rc and .load (uptime before and after, taken while the lock is held).
B=$(cd "$(dirname "$0")" && pwd); LAB=$(dirname "$B")
name=$1; shift; base="$B/prelim/$name"; mkdir -p "$B/prelim"
"$B/lock-run.sh" sh -c '
  base=$1; shift
  echo "before: $(date "+%Y-%m-%d %H:%M:%S") $(uptime)" > "$base.load"
  "$@" > "$base.out" 2> "$base.err"; rc=$?
  echo "after:  $(date "+%Y-%m-%d %H:%M:%S") $(uptime) (exit $rc)" >> "$base.load"
  echo $rc > "$base.rc"' sh "$base" "$@"
cat "$base.rc"
