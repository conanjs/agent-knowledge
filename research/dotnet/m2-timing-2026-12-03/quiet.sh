#!/bin/sh
# quiet.sh <output base path> <command ...>
# Run ONE timing command on a quiet machine (copied 2026-12-02 from the V8 lab's third pass; same machine-wide lock):
#   1. (NEEDS_SCREEN=1) wait until the screen is unlocked: up to SCREEN_WAIT seconds (default 7200), else write "NOT RUN: screen locked".
#   2. take the machine-wide lab lock (the same one timed.sh and the browser runner use), so nothing else is timed at that moment;
#   3. wait until the one-minute load average is below LOAD_LIMIT (default 3.0): up to LOAD_WAIT seconds (default 600);
#      if it never gets there, the run is still made and the .load file says "gate: not reached";
#   4. write `uptime` before and after the command to <base>.load, stdout to <base>.out, stderr to <base>.err, the exit code to <base>.rc;
#      a run that exits 4 (the browser runner's INVALID) is repeated, up to 3 attempts.
# SMOKE=1 skips step 1's long wait (60 s) and step 3 (for a path check before the real pass).
base=$1; shift
mkdir -p "$(dirname "$base")"
L=/tmp/perf-reviewer/locks/lab.lock
LIMIT=${LOAD_LIMIT:-3.0}; LWAIT=${LOAD_WAIT:-600}; SWAIT=${SCREEN_WAIT:-7200}
[ -n "$SMOKE" ] && { LWAIT=0; SWAIT=60; }
locked() { ioreg -n Root -d1 -a 2>/dev/null | grep -A1 IOConsoleLocked | grep -q true; }
load1() { uptime | sed 's/.*load averages*: *//' | awk '{print $1}' | tr -d ','; }
# Once one windowed run has given up on a locked screen, the flag file makes the following windowed runs give up at once
# (they are run later with retry-failed.py, after the flag is removed), so that a locked screen cannot stall the whole pass.
FLAG=/tmp/perf-reviewer/locks/screen-locked.flag
if [ -n "$NEEDS_SCREEN" ]; then
  if [ -f "$FLAG" ] && locked; then echo "NOT RUN: screen locked (flag set by an earlier run)" > "$base.load"; echo 3 > "$base.rc"; exit 3; fi
  rm -f "$FLAG"
  t=0
  while locked; do
    [ "$t" -ge "$SWAIT" ] && { date > "$FLAG"; echo "NOT RUN: screen locked for $SWAIT s" > "$base.load"; echo 3 > "$base.rc"; exit 3; }
    sleep 20; t=$((t + 20))
  done
fi
mkdir -p /tmp/perf-reviewer/locks
i=0
while ! mkdir "$L" 2>/dev/null; do
  pid=$(cat "$L/pid" 2>/dev/null)
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then rm -rf "$L"; continue; fi
  i=$((i + 1)); [ "$i" -gt 7200 ] && { echo "NOT RUN: lab lock busy for 60 minutes" > "$base.load"; echo 5 > "$base.rc"; exit 5; }
  sleep 0.5
done
echo $$ > "$L/pid"
trap 'rm -rf "$L"' EXIT INT TERM
gate="reached"; t=0
if [ "$LWAIT" -gt 0 ]; then
  while [ "$(echo "$(load1) < $LIMIT" | bc -l)" != "1" ]; do
    [ "$t" -ge "$LWAIT" ] && { gate="not reached"; break; }
    sleep 10; t=$((t + 10))
  done
else gate="skipped (smoke)"; fi
{ echo "gate: $gate (limit $LIMIT, waited ${t}s)"; echo "before: $(date +%H:%M:%S) $(uptime)"; } > "$base.load"
# A browser run whose page did not report the visibility its mode needs exits 4 (INVALID): it is repeated, up to 3 attempts in all;
# the output of an invalid attempt is kept as <base>.invalid<n>.out / .err.
n=1
while :; do
  LAB_LOCK_HELD=1 "$@" > "$base.out" 2> "$base.err"; rc=$?
  echo "after:  $(date +%H:%M:%S) $(uptime) (attempt $n, exit $rc)" >> "$base.load"
  [ "$rc" -ne 4 ] && break
  [ "$n" -ge 3 ] && break
  mv "$base.out" "$base.invalid$n.out"; mv "$base.err" "$base.invalid$n.err"
  n=$((n + 1)); sleep 3
  echo "before: $(date +%H:%M:%S) $(uptime)" >> "$base.load"
done
echo "$rc" > "$base.rc"
sleep 2
exit "$rc"
