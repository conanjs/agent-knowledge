#!/bin/sh
# pass.sh: the Phase 2 pass of area bun-deno (event-loop blocking in Bun 1.4.5 and Deno 2.9.8; Node.js 24.22.1 as reference).
# Run from $LAB as `sh bun-deno/pass.sh`. Every line goes through tools/quiet.sh (lab lock, load gate, uptime before/after,
# .out/.err/.rc/.load). Outputs: bun-deno/out/<case>-<n>.*; CPU profiles in bun-deno/out/profiles/ (*.cpuprofile is git-ignored;
# the .md reports are small). No line downloads anything; every container runs with --network none.
# Expected duration: about 12 to 15 minutes on a quiet machine (about 110 runs of 2 to 12 s, plus 2 s after each).
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
O="$LAB/bun-deno/out"
mkdir -p "$O/profiles"
BUN="docker run --rm --network none -v $LAB:/lab -w /lab oven/bun:1.4.5"
DENO="docker run --rm --network none -e DENO_NO_UPDATE_CHECK=1 -v $LAB:/lab -w /lab denoland/deno:alpine-2.9.8"
NODE="docker run --rm --network none -v $LAB:/lab -w /lab node:24.22.1-bookworm-slim"

for n in 1 2 3; do
  # 1. Support matrix of the Node.js measurement APIs, each tried against a known 100 ms block.
  "$Q" "$O/api-matrix-bun-$n"  $BUN bun bun-deno/api-matrix.mjs
  "$Q" "$O/api-matrix-deno-$n" $DENO deno run -A --v8-flags=--expose-gc bun-deno/api-matrix.mjs
  "$Q" "$O/api-matrix-node-$n" $NODE node --expose-gc bun-deno/api-matrix.mjs

  # 2. Calibration of the probe heartbeat (1 ms and 10 ms) against blocks of 5, 20, 50, 100, 250 ms.
  for rt in bun deno; do
    for iv in 1 10; do
      if [ $rt = bun ]; then "$Q" "$O/calib-hb$iv-bun-$n" $BUN bun bun-deno/calib.mjs mode=hb interval=$iv
      else "$Q" "$O/calib-hb$iv-deno-$n" $DENO deno run -A bun-deno/calib.mjs mode=hb interval=$iv; fi
    done
  done

  # 2b. What the heartbeat itself costs (CPU per second of idle time: none, 10 ms, 1 ms).
  "$Q" "$O/calib-cost-bun-$n"  $BUN bun bun-deno/calib.mjs mode=cost
  "$Q" "$O/calib-cost-deno-$n" $DENO deno run -A bun-deno/calib.mjs mode=cost

  # 3. Calibration of perf_hooks.monitorEventLoopDelay at resolutions 1, 10, 20 ms against the same blocks.
  for res in 1 10 20; do
    "$Q" "$O/calib-eld$res-bun-$n"  $BUN bun bun-deno/calib.mjs mode=eld resolution=$res
    "$Q" "$O/calib-eld$res-deno-$n" $DENO deno run -A bun-deno/calib.mjs mode=eld resolution=$res
  done

  # 4. monitorEventLoopDelay versus the callback a 50 ms block runs in (timer, interval, immediate, fs, worker, HTTP, fetch).
  "$Q" "$O/eld-sources-bun-$n"  $BUN bun bun-deno/eld-sources.mjs resolution=10
  "$Q" "$O/eld-sources-deno-$n" $DENO deno run -A bun-deno/eld-sources.mjs resolution=10

  # 5. Timer granularity (gap floor) per wake-up mechanism; then the same on ONE CPU with and without a spinning worker
  #    (if the floor drops to about 1 ms only when the CPU never idles, the 3 ms floor is the VM waking an idle CPU).
  "$Q" "$O/timer-floor-bun-$n"  $BUN bun bun-deno/timer-floor.mjs
  "$Q" "$O/timer-floor-deno-$n" $DENO deno run -A bun-deno/timer-floor.mjs
  "$Q" "$O/timer-floor-node-$n" $NODE node bun-deno/timer-floor.mjs
  "$Q" "$O/timer-floor-cpu0-bun-$n"      docker run --rm --network none --cpuset-cpus=0 -v $LAB:/lab -w /lab oven/bun:1.4.5 bun bun-deno/timer-floor.mjs n=200
  "$Q" "$O/timer-floor-cpu0-spin-bun-$n" docker run --rm --network none --cpuset-cpus=0 -v $LAB:/lab -w /lab oven/bun:1.4.5 bun bun-deno/timer-floor.mjs n=200 spinner=1
  "$Q" "$O/timer-floor-cpu0-spin-deno-$n" docker run --rm --network none --cpuset-cpus=0 -e DENO_NO_UPDATE_CHECK=1 -v $LAB:/lab -w /lab denoland/deno:alpine-2.9.8 deno run -A bun-deno/timer-floor.mjs n=200 spinner=1

  # 6. Garbage collection as blocking: heartbeat gaps next to each engine's own GC log.
  "$Q" "$O/gc-bun-$n"  docker run --rm --network none -e BUN_JSC_logGC=1 -v $LAB:/lab -w /lab oven/bun:1.4.5 bun bun-deno/gc-pause.mjs
  "$Q" "$O/gc-deno-$n" $DENO deno run -A --v8-flags=--expose-gc,--trace-gc bun-deno/gc-pause.mjs

  # 7. Finding the culprit: --cpu-prof (+ Markdown report) on a program with one known 300 ms blocking function, then the
  #    profile parsed by cpuprofile-top.mjs (self time by time deltas and by sample count).
  "$Q" "$O/culprit-bun-$n" $BUN sh -c "bun --cpu-prof --cpu-prof-md --cpu-prof-dir=bun-deno/out/profiles --cpu-prof-name=culprit-bun-$n bun-deno/culprit.mjs && bun bun-deno/cpuprofile-top.mjs bun-deno/out/profiles/culprit-bun-$n.cpuprofile 4"
  "$Q" "$O/culprit-deno-$n" $DENO sh -c "deno run -A --cpu-prof --cpu-prof-md --cpu-prof-dir=bun-deno/out/profiles --cpu-prof-name=culprit-deno-$n.cpuprofile bun-deno/culprit.mjs && deno run -A bun-deno/cpuprofile-top.mjs bun-deno/out/profiles/culprit-deno-$n.cpuprofile 4"

  # 8. A watchdog worker: detects a 300 ms stall of the main thread; can it read the main thread's stack (node:inspector)?
  "$Q" "$O/watchdog-bun-$n"      $BUN bun bun-deno/watchdog.mjs
  "$Q" "$O/watchdog-open-bun-$n" $BUN bun bun-deno/watchdog.mjs open=1
  "$Q" "$O/watchdog-deno-$n"     $DENO deno run -A bun-deno/watchdog.mjs
  "$Q" "$O/watchdog-node-$n"     $NODE node bun-deno/watchdog.mjs

  # 9. An external debugger pauses a process whose main thread is blocked (3 s busy loop) and reads the stack.
  "$Q" "$O/inspect-pause-deno-$n" $DENO sh -c "deno run -A --inspect=127.0.0.1:9229 bun-deno/busy-target.mjs & sleep 0.3; deno run -A bun-deno/inspect-pause-client.mjs proto=cdp url=http://127.0.0.1:9229; wait"
  "$Q" "$O/inspect-pause-bun-$n"  $BUN sh -c "bun --inspect=127.0.0.1:6499/lab bun-deno/busy-target.mjs & sleep 0.3; bun bun-deno/inspect-pause-client.mjs proto=webkit url=ws://127.0.0.1:6499/lab; wait"

  # 10. Which OS thread does what: thread names and CPU per thread during a timer, a file read, a 256 MiB fetch() download
  #     (body reader discarding chunks; the server is a separate process in the same container) and a Worker.
  "$Q" "$O/threads-bun-$n"  $BUN sh -c "bun bun-deno/byte-server.mjs port=8099 & S=\$!; sleep 0.5; bun bun-deno/threads.mjs url=http://127.0.0.1:8099 mib=256; kill \$S"
  "$Q" "$O/threads-deno-$n" $DENO sh -c "deno run -A bun-deno/byte-server.mjs port=8099 & S=\$!; sleep 0.8; deno run -A bun-deno/threads.mjs url=http://127.0.0.1:8099 mib=256; kill \$S"

  # 11. Deno's undocumented tokio runtime metrics (DENO_TOKIO_METRICS=1): busy time per 500 ms interval around two known
  #     blocks (200 ms and 100 ms), a utilization figure for the JavaScript thread.
  "$Q" "$O/tokio-metrics-deno-$n" $DENO sh -c 'DENO_TOKIO_METRICS=1 DENO_TOKIO_METRICS_INTERVAL=500 deno run -A bun-deno/tokio-metrics.mjs 2> /tmp/m.txt; grep -E "^ *(total_busy_duration|elapsed|total_polls_count|total_park_count):" /tmp/m.txt | paste - - - -'
done

# 12. Deno's built-in OpenTelemetry: which metrics it exports while the program blocks three times for 200 ms (once).
"$Q" "$O/otel-deno-1" $DENO sh -c "deno run -A bun-deno/otel-receiver.mjs seconds=7 & sleep 0.8; OTEL_DENO=true OTEL_EXPORTER_OTLP_PROTOCOL=http/json OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4318 OTEL_METRIC_EXPORT_INTERVAL=1000 OTEL_SERVICE_NAME=lab deno run -A bun-deno/otel-app.mjs; wait"

# WINDOWED
# (none: this area runs only server runtimes in Linux containers)
