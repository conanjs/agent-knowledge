#!/bin/sh
# lock-run.sh <command ...> (W3, Phase 1 only): the same machine-wide lab lock as tools/timed.sh (mkdir of
# /tmp/perf-reviewer/locks/lab.lock + pid file + removal on exit, stale-pid recovery), but polled every 50 ms instead of 500 ms.
# Why: with timed.sh's 500 ms poll, another session's back-to-back batch (whose next run takes the lock a few ms after the last
# one released it) kept this area's runs waiting for over 10 minutes on 2026-12-03. Gives up after 20 minutes (exit 5).
L=/tmp/perf-reviewer/locks/lab.lock
mkdir -p /tmp/perf-reviewer/locks
i=0
while ! mkdir "$L" 2>/dev/null; do
  pid=$(cat "$L/pid" 2>/dev/null)
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then rm -rf "$L"; continue; fi
  i=$((i + 1)); [ "$i" -gt 24000 ] && { echo "[lock-run] NOT RUN: the lab lock was busy for 20 minutes" >&2; exit 5; }
  sleep 0.05
done
echo $$ > "$L/pid"
trap 'rm -rf "$L"' EXIT INT TERM
LAB_LOCK_HELD=1 "$@"
