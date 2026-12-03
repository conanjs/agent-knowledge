#!/bin/sh
# pass-extra-webkit.sh (area download-browser): browser-saved downloads in headless WebKit (revision 2311) through the
# playwright-core 1.61.1 package already on this Mac (download-browser/wk-run.mjs), 2026-12-03 from about 11:55.
# Run from the lab folder: sh download-browser/pass-extra-webkit.sh
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
D="$LAB/download-browser"
O="$D/out"
export NEEDS_SCREEN=1 LOAD_LIMIT=3.0 LOAD_WAIT=45
for n in 1 2 3; do
"$Q" "$O/dl-webkit-download-attr-256M-$n" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/wk-run.mjs"
"$Q" "$O/dl-webkit-download-attr-blocked-256M-$n" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/wk-run.mjs"
done
