#!/bin/sh
# prelim-gzip.sh (area download-browser): round 3 of the preliminary runs (2026-12-03 after 00:35): the gzip cases again with
# the xorshift text body (ratio about 1.8:1), and two blocked cases to check the rAF fix. Run inside one lock hold:
#   sh tools/timed.sh sh download-browser/prelim-gzip.sh
LAB=$(cd "$(dirname "$0")/.." && pwd); D="$LAB/download-browser"; P="$D/prelim"
r() { n=$1; shift; echo "[prelim3] $n $(date +%H:%M:%S)"; sh "$D/prelim-one.sh" "$P/$n" "$@"; }
r chrome-arrayBuffer-256M-gzip sh "$D/case.sh" chrome arrayBuffer 256M 0 gzip
r chrome-arrayBuffer-256M-gzip+rscd sh "$D/case.sh" chrome arrayBuffer 256M 0 gzip,rscd
r edge-arrayBuffer-256M-gzip sh "$D/case.sh" edge arrayBuffer 256M 0 gzip
r firefox-arrayBuffer-256M-gzip sh "$D/case.sh" firefox arrayBuffer 256M 0 gzip
r firefox-text-256M-gzip sh "$D/case.sh" firefox text 256M 0 gzip
r trace-chrome-arrayBuffer-256M-gzip env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":"gzip"}' node "$D/trace-run.mjs" --browser=chrome
r trace-chrome-arrayBuffer-256M-gzip+rscd env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":"gzip,rscd"}' node "$D/trace-run.mjs" --browser=chrome --browser-flags=--enable-features=RendererSideContentDecoding
r firefox-worker-start-main-blocked-256M-raffix sh "$D/case.sh" firefox worker-start-main-blocked 256M
r chrome-arrayBuffer-main-blocked-256M-raffix sh "$D/case.sh" chrome arrayBuffer-main-blocked 256M
