#!/bin/sh
# netem-pass.sh: tracker T-168, download-server over a delayed / lossy link (netem on the data port, see netem-case.sh).
# Run from the lab folder: sh download-server/netem-pass.sh. Every run goes through tools/quiet.sh (lab lock, load gate:
# one-minute load below 3.0, waited for up to 45 s; uptime before/after); outputs: download-server/out/net-<cond>-<rt>-<case>-<n>.*
# 3 conditions (lo = plain loopback control from the same runner, d10 = delay 10ms, d25l1 = delay 25ms loss 1%)
# x 3 runtimes x 3 cases (fetch-reader, fetch-ab, node:http discard; 256 MiB each) x 3 repetitions (interleaved) = 81 runs.
# Read the outputs with: node download-server/aggregate.mjs download-server/out net-
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
D="$LAB/download-server"
export LOAD_LIMIT=3.0 LOAD_WAIT=45
cd "$LAB" || exit 1
CASES='
fetch-reader-256m|variant=fetch-reader size=256m
fetch-ab-256m|variant=fetch-ab size=256m
http-discard-256m|variant=http-discard size=256m
'
for n in 1 2 3; do
  for cond in lo d10 d25l1; do
    for rt in node bun deno; do
      echo "$CASES" | while IFS='|' read -r name args; do
        [ -z "$name" ] && continue
        # shellcheck disable=SC2086
        "$Q" "$D/out/net-$cond-$rt-$name-$n" sh "$D/netem-case.sh" "$cond" "$rt" $args
      done
    done
  done
done
