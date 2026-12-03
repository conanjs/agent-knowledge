#!/bin/sh
# timed.sh <command ...>: run one TIMING command while holding the machine-wide lab lock, so that no other timing run and no
# browser window of another agent runs at the same moment. Use it for every run whose result is a time.
# Windowed browser runs (chrome.sh --mode=visible and the hidden modes, wk.sh) take the same lock by themselves.
L=/tmp/perf-reviewer/locks/lab.lock
# Added 2026-12-02 (event-loop-blocking lab): a caller that already holds the lock (quiet.sh, an outer timed.sh) sets
# LAB_LOCK_HELD; then run the command directly instead of waiting for our own lock (which would deadlock).
[ -n "$LAB_LOCK_HELD" ] && exec "$@"
i=0
while ! mkdir "$L" 2>/dev/null; do
  pid=$(cat "$L/pid" 2>/dev/null)
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then rm -rf "$L"; continue; fi
  i=$((i + 1)); [ "$i" -gt 2400 ] && { echo "[timed] NOT RUN: the lab lock was busy for 20 minutes" >&2; exit 5; }
  sleep 0.5
done
echo $$ > "$L/pid"
trap 'rm -rf "$L"' EXIT INT TERM
LAB_LOCK_HELD=1 "$@"
