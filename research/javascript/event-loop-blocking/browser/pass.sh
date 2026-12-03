#!/bin/sh
# pass.sh (W3 browser area): the Phase 2 timing pass for "detecting and measuring blocking in browser pages".
# Run from $LAB as `sh browser/pass.sh` (tools/run-pass.sh runs the part above "# WINDOWED"; `--windowed` the part below).
# Every line goes through tools/quiet.sh (lab lock, load gate, uptime before and after, .out/.err/.rc/.load in browser/out/).
# Headless part: 36 runs, about 8 minutes on an idle machine (runs of 6 to 20 s each, plus 2 s per line in quiet.sh and the
# load-gate wait). Windowed part: 14 runs, about 5 minutes. Large files: input-run.mjs --trace writes browser/big/ (git-ignored).
# Scripts: support.js (API and entry-type matrix, performance.now() resolution), calib.js / calib-mc.js / calib-quiet.js
# (known blocks in a timer task, a requestAnimationFrame callback, a microtask chain and forced layout, against longtask,
# long-animation-frame, rAF gaps and heartbeats), worker-main.js + spin-worker.mjs (a busy Worker and the main thread),
# input-run.mjs (trusted input over the DevTools protocol or WebDriver BiDi: Event Timing; --trace and --profile: finding the
# blocking function). Firefox times: the runners turn Firefox's timer-precision reduction off (privacy.reduceTimerPrecision=false).
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
O="$LAB/browser/out"
RUN="$LAB/tools/browser-run.mjs"
IN="$LAB/browser/input-run.mjs"
FL="--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows"
cd "$LAB" || exit 1
mkdir -p "$O"

# 1. Support matrix and performance.now() resolution, without and with cross-origin isolation (--coi).
"$Q" "$O/support-chrome-1" node "$RUN" --browser=chrome --mode=headless --browser-flags="$FL" --module browser/support.js
"$Q" "$O/support-chrome-coi-1" node "$RUN" --browser=chrome --mode=headless --browser-flags="$FL" --coi --module browser/support.js
"$Q" "$O/support-edge-1" node "$RUN" --browser=edge --mode=headless --browser-flags="$FL" --module browser/support.js
"$Q" "$O/support-edge-coi-1" node "$RUN" --browser=edge --mode=headless --browser-flags="$FL" --coi --module browser/support.js
"$Q" "$O/support-firefox-1" node "$RUN" --browser=firefox --mode=headless --module browser/support.js
"$Q" "$O/support-firefox-coi-1" node "$RUN" --browser=firefox --mode=headless --coi --module browser/support.js
# Firefox with its default timer precision (the shared runner turns privacy.reduceTimerPrecision off): input-run.mjs --script.
"$Q" "$O/support-firefox-defaultprefs-1" node "$IN" --browser=firefox --ff-default-prefs --script=browser/support.js
"$Q" "$O/support-firefox-defaultprefs-coi-1" node "$IN" --browser=firefox --ff-default-prefs --coi --script=browser/support.js

# 2. Calibration: 1 ms timer heartbeat + requestAnimationFrame loop, 3 runs per browser.
for n in 1 2 3; do
"$Q" "$O/calib-chrome-$n" node "$RUN" --browser=chrome --mode=headless --browser-flags="$FL" --module browser/calib.js
"$Q" "$O/calib-edge-$n" node "$RUN" --browser=edge --mode=headless --browser-flags="$FL" --module browser/calib.js
"$Q" "$O/calib-firefox-$n" node "$RUN" --browser=firefox --mode=headless --module browser/calib.js
done
# 3. Calibration variants, one run each: MessageChannel heartbeat; observers only (no heartbeat, no rAF loop).
"$Q" "$O/calib-mc-chrome-1" node "$RUN" --browser=chrome --mode=headless --browser-flags="$FL" --module browser/calib-mc.js
"$Q" "$O/calib-mc-edge-1" node "$RUN" --browser=edge --mode=headless --browser-flags="$FL" --module browser/calib-mc.js
"$Q" "$O/calib-mc-firefox-1" node "$RUN" --browser=firefox --mode=headless --module browser/calib-mc.js
"$Q" "$O/calib-quiet-chrome-1" node "$RUN" --browser=chrome --mode=headless --browser-flags="$FL" --module browser/calib-quiet.js
"$Q" "$O/calib-quiet-edge-1" node "$RUN" --browser=edge --mode=headless --browser-flags="$FL" --module browser/calib-quiet.js
# Default headless Chrome (no backgrounding flags), one run: does the default change what the detectors see?
"$Q" "$O/calib-chrome-default-1" node "$RUN" --browser=chrome --mode=headless --module browser/calib.js

# 4. A busy dedicated Worker against the main thread, 3 runs per browser.
for n in 1 2 3; do
"$Q" "$O/worker-chrome-$n" node "$RUN" --browser=chrome --mode=headless --browser-flags="$FL" --module browser/worker-main.js
"$Q" "$O/worker-edge-$n" node "$RUN" --browser=edge --mode=headless --browser-flags="$FL" --module browser/worker-main.js
"$Q" "$O/worker-firefox-$n" node "$RUN" --browser=firefox --mode=headless --module browser/worker-main.js
done

# 5. Trusted input (Event Timing, first-input, INP estimate, LoAF firstUIEventTimestamp); Chrome also a trace and a CPU profile.
"$Q" "$O/input-chrome-1" node "$IN" --browser=chrome --browser-flags="$FL" --sizes=0,20,50,100,250 --reps=2
"$Q" "$O/input-edge-1" node "$IN" --browser=edge --browser-flags="$FL" --sizes=0,20,50,100,250 --reps=2
"$Q" "$O/input-firefox-1" node "$IN" --browser=firefox --sizes=0,20,50,100,250 --reps=2
"$Q" "$O/input-chrome-trace-1" node "$IN" --browser=chrome --browser-flags="$FL" --sizes=100 --reps=1 --trace --profile

# WINDOWED
# Needs V at the keyboard, screen unlocked; one browser window at a time (quiet.sh holds the lab lock; browser-run.mjs and
# input-run.mjs open one window each). Chrome: the test tab in front and focused (--mode=focused waits for that, then 3 s).
NEEDS_SCREEN=1; export NEEDS_SCREEN
for n in 1 2 3; do
"$Q" "$O/w-calib-chrome-focused-$n" node "$RUN" --browser=chrome --mode=focused --browser-flags="$FL" --module browser/calib.js
done
"$Q" "$O/w-support-chrome-focused-1" node "$RUN" --browser=chrome --mode=focused --browser-flags="$FL" --module browser/support.js
"$Q" "$O/w-worker-chrome-focused-1" node "$RUN" --browser=chrome --mode=focused --browser-flags="$FL" --module browser/worker-main.js
"$Q" "$O/w-input-chrome-visible-1" node "$IN" --browser=chrome --visible --browser-flags="$FL" --sizes=0,20,50,100,250 --reps=2
"$Q" "$O/w-calib-firefox-visible-1" node "$RUN" --browser=firefox --mode=visible --module browser/calib.js
"$Q" "$O/w-input-firefox-visible-1" node "$IN" --browser=firefox --visible --sizes=0,20,50,100,250 --reps=2
# WebKit (Playwright build 2311) runs only windowed: support matrix, calibration (3 runs), MessageChannel variant, worker.
"$Q" "$O/w-support-webkit-1" node "$RUN" --browser=webkit --mode=visible --module browser/support.js
for n in 1 2 3; do
"$Q" "$O/w-calib-webkit-$n" node "$RUN" --browser=webkit --mode=visible --module browser/calib.js
done
"$Q" "$O/w-calib-mc-webkit-1" node "$RUN" --browser=webkit --mode=visible --module browser/calib-mc.js
"$Q" "$O/w-worker-webkit-1" node "$RUN" --browser=webkit --mode=visible --module browser/worker-main.js
