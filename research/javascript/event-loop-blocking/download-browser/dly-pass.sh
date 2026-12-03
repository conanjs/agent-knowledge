#!/bin/sh
# dly-pass.sh (tracker T-169, attempt 2): Chrome download cases with the page opened through tools/delay-proxy.mjs, a
# user-level TCP proxy that holds every chunk <delay> ms in each direction (no root, no pf/dummynet; attempt 1's pf shaping
# never took effect, t108-attempt-1/README.md). The runner's server listens on LAB_PORT; the page is opened on LAB_PUBLIC_PORT
# (the proxy). Bandwidth comes from the server route's own send rate (case.sh's rate, bytes per second); the proxy adds only
# delay and cannot drop packets, so there is no loss condition.
# Conditions (as the server netem pass): c0 = proxy, 0 ms, no rate (the proxy's own cost); c1 = 10 ms one way (RTT about
# 20 ms), 140 MB/s; c2 = 25 ms one way (RTT about 50 ms), 25 MB/s. Before each condition tools/delay-proxy-check.mjs measures
# connect + 1-byte reply through the proxy 5 times (and a 32 MiB SHA-256 check); the pass stops if the median is not
# between 2 x delay and 2 x delay + 6 ms. 3 cases x 3 runs per condition, through quiet.sh.
LAB=$(cd "$(dirname "$0")/.." && pwd); Q="$LAB/tools/quiet.sh"; O="$LAB/download-browser/out"; C="sh $LAB/download-browser/case.sh"
PORT=18090; PUB=18091
export NEEDS_SCREEN=1 LOAD_LIMIT=${LOAD_LIMIT:-3.0} LOAD_WAIT=${LOAD_WAIT:-45} SCREEN_WAIT=${SCREEN_WAIT:-1800}
cd "$LAB" || exit 1
mkdir -p "$O"
for spec in "c0 0 0" "c1 10 140000000" "c2 25 25000000"; do
  set -- $spec; cond=$1; delay=$2; rate=$3
  node "$LAB/tools/delay-proxy.mjs" "$PUB" "$PORT" "$delay" > "$O/dly-$cond-proxy.log" 2>&1 &
  PX=$!; sleep 1
  sh "$LAB/tools/timed.sh" node "$LAB/tools/delay-proxy-check.mjs" "$PUB" "$PORT" "$cond" | tee -a "$O/dly-rtt-checks.txt" > "$O/dly-$cond-check.json" || { echo "integrity check failed ($cond)"; kill $PX; exit 1; }
  node -e "const j=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); const r=[...j.connectPlusReplyMs].sort((a,b)=>a-b)[2]; const d=Number(process.argv[2]);
    if (!(r >= 2*d && r <= 2*d + 6)) { console.error('RTT check failed: median '+r+' ms for one-way '+d+' ms'); process.exit(1); }" "$O/dly-$cond-check.json" "$delay" \
    || { kill $PX; exit 1; }
  for n in 1 2 3; do
    for v in arrayBuffer reader-discard blob; do
      LAB_PORT=$PORT LAB_PUBLIC_PORT=$PUB "$Q" "$O/dly-$cond-chrome-$v-256M-$n" $C chrome $v 256M "$rate"
    done
  done
  kill $PX; wait $PX 2>/dev/null
done
echo "dly-pass done $(date +%H:%M:%S)"
