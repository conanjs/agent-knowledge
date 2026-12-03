#!/bin/sh
# prelim.sh <name> <command ...>: one PRELIMINARY timing run of the node area, through tools/timed.sh (machine-wide lab lock).
# Writes node/prelim/<name>.out (stdout), .err (stderr), .load (uptime before and after, taken while the lock is held), .rc.
LAB=$(cd "$(dirname "$0")/.." && pwd)
name=$1; shift
base="$LAB/node/prelim/$name"
mkdir -p "$(dirname "$base")"
export PRELIM_BASE="$base"
sh "$LAB/tools/timed.sh" sh -c '
  echo "before: $(date +%Y-%m-%dT%H:%M:%S) $(uptime)" > "$PRELIM_BASE.load"
  "$@" > "$PRELIM_BASE.out" 2> "$PRELIM_BASE.err"; rc=$?
  echo "after:  $(date +%Y-%m-%dT%H:%M:%S) $(uptime)" >> "$PRELIM_BASE.load"
  echo $rc > "$PRELIM_BASE.rc"' sh "$@"
echo "[$name] rc=$(cat "$base.rc" 2>/dev/null) $(tail -1 "$base.load" 2>/dev/null)"
