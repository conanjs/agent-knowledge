#!/bin/sh
# pass-extra.sh (area download-browser): the two browser cases that Phase 2 left "not measured", run on 2026-12-03 from 11:30
# at the coordinator's request (V: run every case this Mac can run). Run from the lab folder: sh download-browser/pass-extra.sh
#   1. A browser-handled download: the page clicks <a download> on a 256 MiB or 1 GiB attachment; trace-run.mjs allows the
#      download into download-browser/dl-tmp/ (git-ignored, emptied after each run) and answers the page when
#      Browser.downloadProgress reports "completed". download-attr-blocked: the page busy-waits 1000 ms 100 ms after the click.
#   2. HTTPS in Chrome and Edge: the page and the bodies over TLS with certs/cert.pem; only that certificate is trusted
#      (--ignore-certificate-errors-spki-list, computed by trace-run.mjs). Compared with plain HTTP in the same runner.
# Every line runs through tools/quiet.sh with NEEDS_SCREEN=1, LOAD_LIMIT=3.0, LOAD_WAIT=45 (lock, load gate, uptime in .load).
# Firefox and WebKit over HTTPS are not run: see download-browser/dd-part.md notes (no profile-only way to trust the certificate).
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
D="$LAB/download-browser"
O="$D/out"
DL="$D/dl-tmp"
export NEEDS_SCREEN=1 LOAD_LIMIT=3.0 LOAD_WAIT=45
# ---- chrome: browser-handled download (<a download>), headless, no trace ----
"$Q" "$O/dl-chrome-download-attr-256M-1" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-blocked-256M-1" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-1G-1" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-256M-2" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-blocked-256M-2" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-1G-2" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-256M-3" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-blocked-256M-3" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
"$Q" "$O/dl-chrome-download-attr-1G-3" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --download-dir="$DL"
# ---- chrome: HTTPS against plain HTTP, same runner (trace-run.mjs --no-trace), headless ----
"$Q" "$O/tls-chrome-https-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --https
"$Q" "$O/tls-chrome-http-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace
"$Q" "$O/tls-chrome-https-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --https
"$Q" "$O/tls-chrome-http-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace
"$Q" "$O/tls-chrome-https-arrayBuffer-256M-2" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --https
"$Q" "$O/tls-chrome-http-arrayBuffer-256M-2" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace
"$Q" "$O/tls-chrome-https-reader-discard-256M-2" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --https
"$Q" "$O/tls-chrome-http-reader-discard-256M-2" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace
"$Q" "$O/tls-chrome-https-arrayBuffer-256M-3" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --https
"$Q" "$O/tls-chrome-http-arrayBuffer-256M-3" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace
"$Q" "$O/tls-chrome-https-reader-discard-256M-3" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace --https
"$Q" "$O/tls-chrome-http-reader-discard-256M-3" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --no-trace
# ---- chrome: traces (one run each) ----
"$Q" "$O/trace-chrome-download-attr-256M-1" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --download-dir="$DL"
"$Q" "$O/trace-chrome-download-attr-blocked-256M-1" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --download-dir="$DL"
"$Q" "$O/trace-chrome-https-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --https
"$Q" "$O/trace-chrome-https-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome --https
# ---- edge: browser-handled download (<a download>), headless, no trace ----
"$Q" "$O/dl-edge-download-attr-256M-1" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-blocked-256M-1" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-1G-1" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-256M-2" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-blocked-256M-2" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-1G-2" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-256M-3" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-blocked-256M-3" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
"$Q" "$O/dl-edge-download-attr-1G-3" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --download-dir="$DL"
# ---- edge: HTTPS against plain HTTP, same runner (trace-run.mjs --no-trace), headless ----
"$Q" "$O/tls-edge-https-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --https
"$Q" "$O/tls-edge-http-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace
"$Q" "$O/tls-edge-https-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --https
"$Q" "$O/tls-edge-http-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace
"$Q" "$O/tls-edge-https-arrayBuffer-256M-2" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --https
"$Q" "$O/tls-edge-http-arrayBuffer-256M-2" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace
"$Q" "$O/tls-edge-https-reader-discard-256M-2" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --https
"$Q" "$O/tls-edge-http-reader-discard-256M-2" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace
"$Q" "$O/tls-edge-https-arrayBuffer-256M-3" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --https
"$Q" "$O/tls-edge-http-arrayBuffer-256M-3" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace
"$Q" "$O/tls-edge-https-reader-discard-256M-3" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace --https
"$Q" "$O/tls-edge-http-reader-discard-256M-3" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --no-trace
# ---- edge: traces (one run each) ----
"$Q" "$O/trace-edge-download-attr-256M-1" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --download-dir="$DL"
"$Q" "$O/trace-edge-download-attr-blocked-256M-1" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --download-dir="$DL"
"$Q" "$O/trace-edge-https-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --https
"$Q" "$O/trace-edge-https-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge --https
"$Q" "$O/trace-edge-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge
