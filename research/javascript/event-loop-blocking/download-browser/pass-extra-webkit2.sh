#!/bin/sh
# pass-extra-webkit2.sh (area download-browser, tracker T-107, approved by V 2026-12-03): WebKit over HTTPS (ignoreHTTPSErrors on a
# throwaway context whose only origin is the loopback lab server; certificate verification skipped, TLS still runs) against
# HTTP from the same runner, and the 1 GiB browser-saved download (also with the page blocked 1000 ms). Headless WebKit
# revision 2311 through the playwright-core 1.61.1 package already on this Mac (download-browser/wk-run.mjs), so the screen
# is not needed. Run from the lab folder: sh download-browser/pass-extra-webkit2.sh
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
D="$LAB/download-browser"
O="$D/out"
export LOAD_LIMIT=3.0 LOAD_WAIT=45
for n in 1 2 3; do
for v in arrayBuffer reader-discard; do
"$Q" "$O/tls-webkit-https-$v-256M-$n" env DLB_CASE="{\"variant\":\"$v\",\"size\":\"256M\",\"rate\":0,\"extra\":\"\"}" node "$D/wk-run.mjs" --https
"$Q" "$O/tls-webkit-http-$v-256M-$n" env DLB_CASE="{\"variant\":\"$v\",\"size\":\"256M\",\"rate\":0,\"extra\":\"\"}" node "$D/wk-run.mjs"
done
"$Q" "$O/dl-webkit-download-attr-1G-$n" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/wk-run.mjs"
"$Q" "$O/dl-webkit-download-attr-blocked-1G-$n" env DLB_CASE='{"variant":"download-attr-blocked","size":"1G","rate":0,"extra":""}' node "$D/wk-run.mjs"
done
# replacement for tls-webkit-https-reader-discard-256M-2 (the page reported "TypeError: Load failed" after the server had sent 254.8 MB)
"$Q" "$O/tls-webkit-https-reader-discard-256M-4" env DLB_CASE="{\"variant\":\"reader-discard\",\"size\":\"256M\",\"rate\":0,\"extra\":\"\"}" node "$D/wk-run.mjs" --https
