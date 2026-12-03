#!/bin/sh
# pass.sh: the Phase 2 pass of the node area (detecting and measuring event-loop blocking in Node.js).
# Run from $LAB as `sh node/pass.sh`. Every line goes through tools/quiet.sh (lab lock, load gate, uptime before/after,
# .out/.err/.rc/.load under node/out/). 3 repetitions per timing case; non-timing checks once. No windowed lines (none needed).
# Scratch files (reports, profiles, traces) go to node/tmp/ (git-ignored) and are deleted by the case scripts.
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
O="$LAB/node/out"
IMG=node:24.22.1-bookworm-slim
DI="docker run --rm --network none -v $LAB:/lab -w /lab $IMG"
DN="$DI node"
H22=$HOME/.nvm/versions/node/v22.23.4/bin/node
H24=$HOME/.nvm/versions/node/v24.22.1/bin/node
H25=$HOME/.nvm/versions/node/v25.7.0/bin/node
cd "$LAB" || exit 1

# --- API availability and defaults (not timing; once per build) ---
"$Q" "$O/api-matrix-c24" $DN node/api-matrix.mjs
"$Q" "$O/api-matrix-h22" "$H22" node/api-matrix.mjs
"$Q" "$O/api-matrix-h24" "$H24" node/api-matrix.mjs
"$Q" "$O/api-matrix-h25" "$H25" node/api-matrix.mjs

for n in 1 2 3; do
  # --- calibration: monitorEventLoopDelay (interval mode at 1/10/20 ms, iteration mode) and the probe heartbeat (1/10 ms) ---
  "$Q" "$O/eld-calibrate-interval-c24-$n" $DN node/eld-calibrate.mjs --res=1,10,20 --blocks=5,20,50,100,250 --trials=5
  "$Q" "$O/eld-calibrate-iteration-c24-$n" $DN node/eld-calibrate.mjs --iteration=true --blocks=5,20,50,100,250 --trials=5
  "$Q" "$O/probe-calibrate-c24-$n" $DN node/probe-calibrate.mjs --intervals=1,10 --trials=3
  "$Q" "$O/eld-calibrate-interval-h24-$n" "$H24" node/eld-calibrate.mjs --res=1,10,20 --blocks=5,20,50,100,250 --trials=5
  "$Q" "$O/probe-calibrate-h24-$n" "$H24" node/probe-calibrate.mjs --intervals=1,10 --trials=3
  # --- the gap floor: timers vs kernel sleeps (container VM vs macOS) ---
  "$Q" "$O/timer-floor-c24-$n" $DN node/timer-floor.mjs
  "$Q" "$O/timer-floor-h24-$n" "$H24" node/timer-floor.mjs
  # --- ELU, saturation vs block, worker ELU; where a block sits vs what the histogram sees ---
  "$Q" "$O/elu-calibrate-c24-$n" $DN node/elu-calibrate.mjs
  "$Q" "$O/eld-iteration-edge-c24-$n" $DN node/eld-iteration-edge.mjs
  # --- the meters' own cost ---
  "$Q" "$O/probe-cost-c24-$n" $DN node/probe-cost.mjs --ms=2000 --rounds=2
  # --- async APIs with a synchronous part ---
  "$Q" "$O/async-sync-part-c24-$n" $DN node/async-sync-part.mjs
  # --- garbage collection as blocking ---
  "$Q" "$O/gc-observe-c24-$n" $DI node --expose-gc node/gc-observe.mjs --retain-mb=300
  # --- finding the culprit ---
  "$Q" "$O/cpuprof-1000us-c24-$n" $DI sh node/cpuprof-case.sh 1000
  "$Q" "$O/cpuprof-100us-c24-$n" $DI sh node/cpuprof-case.sh 100
  "$Q" "$O/report-block-c24-$n" $DN node/report-driver.mjs --block=2000 --signal-after=300
  "$Q" "$O/watchdog-none-c24-$n" $DN node/watchdog.mjs --capture=none --block=1000 --threshold=100
  "$Q" "$O/watchdog-pause-c24-$n" $DN node/watchdog.mjs --capture=pause --block=1000 --threshold=100
  "$Q" "$O/watchdog-profile-c24-$n" $DN node/watchdog.mjs --capture=profile --block=1000 --threshold=100
  "$Q" "$O/trace-c24-$n" $DI sh node/trace-case.sh
done
# once: controls and logs
"$Q" "$O/report-idle-c24-1" $DN node/report-driver.mjs --idle
"$Q" "$O/elu-calibrate-nograce-c24-1" $DN node/elu-calibrate.mjs --grace=0
"$Q" "$O/gc-trace-gc-c24-1" $DI node --expose-gc --trace-gc node/gc-observe.mjs --retain-mb=300
"$Q" "$O/probe-cost-h24-1" "$H24" node/probe-cost.mjs --ms=2000 --rounds=2
