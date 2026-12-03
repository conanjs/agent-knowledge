#!/bin/sh
# prelim-batch.sh <list-file> (W3, Phase 1 only): runs several preliminary timing commands one after another while holding the
# lab lock once (tools/timed.sh), so a batch does not queue for the lock before every run. Each line of the list file is
# "<name> <command ...>" (the command is run by sh from $LAB); writes browser/prelim/<name>.out, .err, .rc and .load (uptime before
# and after each command, taken while the lock is held).
B=$(cd "$(dirname "$0")" && pwd); LAB=$(dirname "$B"); list=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
mkdir -p "$B/prelim"
"$B/lock-run.sh" sh -c '
  B=$1; LAB=$2; list=$3; cd "$LAB"
  while read -r name cmd; do
    case "$name" in ""|\#*) continue;; esac
    base="$B/prelim/$name"
    echo "before: $(date "+%Y-%m-%d %H:%M:%S") $(uptime)" > "$base.load"
    sh -c "$cmd" > "$base.out" 2> "$base.err" < /dev/null; rc=$?
    echo "after:  $(date "+%Y-%m-%d %H:%M:%S") $(uptime) (exit $rc)" >> "$base.load"
    echo $rc > "$base.rc"; echo "$name exit $rc"
  done < "$list"' sh "$B" "$LAB" "$list"
