#!/bin/bash
# run-list.sh <list file> …: runs expanded quiet.sh command lines (from resume-list.sh), one at a time, in order.
# Every line needs the screen unlocked (NEEDS_SCREEN=1: quiet.sh waits for it). Progress goes to pass.log.
LAB=$(cd "$(dirname "$0")/.." && pwd); QUIET="$LAB/tools/quiet.sh"
export NEEDS_SCREEN=1 LOAD_LIMIT=${LOAD_LIMIT:-3.0} LOAD_WAIT=${LOAD_WAIT:-45} SCREEN_WAIT=${SCREEN_WAIT:-28800}
cd "$LAB" || exit 1
for list in "$@"; do
  echo "$(date '+%H:%M:%S') START list $list ($(wc -l < "$list") lines) load $(uptime | sed 's/.*load averages*: *//')" >> pass.log
  while IFS= read -r line; do eval "$line" < /dev/null; done < "$list"
  echo "$(date '+%H:%M:%S') END   list $list" >> pass.log
done
