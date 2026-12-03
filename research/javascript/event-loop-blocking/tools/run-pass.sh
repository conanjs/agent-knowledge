#!/bin/sh
# run-pass.sh [--windowed] <area> …: the Phase 2 timing pass of the event-loop-blocking lab.
# Runs each area's pass.sh, one area after another, with nothing else of this lab running. Each "$Q" line of a pass.sh goes through
# quiet.sh (machine-wide lab lock, one-minute load average gate, uptime before and after, .out/.err/.rc/.load files).
#   default:     the part of each pass.sh above its "# WINDOWED" line (headless browsers, containers, host Node.js);
#   --windowed:  the set-up lines above the first "$Q" line plus the part below "# WINDOWED" (needs the screen unlocked).
# Conditions (uptime, battery, screen) are logged to pass-conditions.txt; progress to pass.log.
LAB=$(cd "$(dirname "$0")/.." && pwd)
PART=headless; [ "$1" = "--windowed" ] && { PART=windowed; shift; }
LOG=$LAB/pass.log; COND=$LAB/pass-conditions.txt
# Load gate for quiet.sh: wait up to LOAD_WAIT s for a one-minute load average below LOAD_LIMIT, then run anyway (logged).
LOAD_LIMIT=${LOAD_LIMIT:-3.0}; LOAD_WAIT=${LOAD_WAIT:-45}; SCREEN_WAIT=${SCREEN_WAIT:-1800}; export LOAD_LIMIT LOAD_WAIT SCREEN_WAIT
snap() { { echo "== $1 $(date '+%Y-%m-%d %H:%M:%S')"; uptime; pmset -g batt | head -2; "$LAB/tools/screen.sh"; } >> "$COND" 2>&1; }
snap "start of $PART pass ($*)"
for area in "$@"; do
  p=$LAB/$area/pass.sh
  [ -f "$p" ] || { echo "$(date '+%H:%M:%S') SKIP $area: no pass.sh" >> "$LOG"; continue; }
  part=$LAB/$area/.pass-$PART.sh
  if [ "$PART" = headless ]; then
    awk '/^# WINDOWED/{exit} {print}' "$p" > "$part"
  else
    awk 'BEGIN{setup=1} /^"\$Q"/{setup=0} /^# WINDOWED/{w=1; next} (setup && !w) || w {print}' "$p" > "$part"
  fi
  # Browser areas wait for an unlocked screen (browser-run.mjs refuses a locked screen); server areas do not need it.
  case $area in browser|download-browser) NEEDS_SCREEN=1; export NEEDS_SCREEN ;; *) unset NEEDS_SCREEN ;; esac
  n=$(grep -c '^"\$Q"' "$part")
  echo "$(date '+%H:%M:%S') START $area $PART ($n lines) load $(uptime | sed 's/.*load averages*: *//')" >> "$LOG"
  snap "start $area $PART"
  (cd "$LAB" && sh "$part") >> "$LAB/$area/pass-$PART.log" 2>&1
  bad=0; for rc in "$LAB/$area"/out/*.rc; do [ -f "$rc" ] && [ "$(cat "$rc")" != "0" ] && bad=$((bad + 1)); done
  echo "$(date '+%H:%M:%S') END   $area $PART; non-zero exit codes in $area/out: $bad" >> "$LOG"
done
snap "end of $PART pass"
echo "$(date '+%H:%M:%S') PASS DONE ($PART)" >> "$LOG"
