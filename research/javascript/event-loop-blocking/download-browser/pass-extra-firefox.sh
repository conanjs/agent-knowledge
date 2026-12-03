#!/bin/sh
# pass-extra-firefox.sh (area download-browser): the Firefox versions of pass-extra.sh, run on 2026-12-03 from about 11:55 with
# download-browser/ff-run.mjs (a profile-only setup: download prefs in user.js; the lab certificate trusted for 127.0.0.1:<port>
# in the profile's cert_override.txt). Run from the lab folder: sh download-browser/pass-extra-firefox.sh
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
D="$LAB/download-browser"
O="$D/out"
DL="$D/dl-tmp"
export NEEDS_SCREEN=1 LOAD_LIMIT=3.0 LOAD_WAIT=45
"$Q" "$O/dl-firefox-download-attr-256M-1" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-blocked-256M-1" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-1G-1" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-256M-2" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-blocked-256M-2" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-1G-2" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-256M-3" env DLB_CASE='{"variant":"download-attr","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-blocked-256M-3" env DLB_CASE='{"variant":"download-attr-blocked","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/dl-firefox-download-attr-1G-3" env DLB_CASE='{"variant":"download-attr","size":"1G","rate":0,"extra":""}' node "$D/ff-run.mjs" --download-dir="$DL"
"$Q" "$O/tls-firefox-https-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --https
"$Q" "$O/tls-firefox-http-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" 
"$Q" "$O/tls-firefox-https-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --https
"$Q" "$O/tls-firefox-http-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" 
"$Q" "$O/tls-firefox-https-arrayBuffer-256M-2" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --https
"$Q" "$O/tls-firefox-http-arrayBuffer-256M-2" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" 
"$Q" "$O/tls-firefox-https-reader-discard-256M-2" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --https
"$Q" "$O/tls-firefox-http-reader-discard-256M-2" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" 
"$Q" "$O/tls-firefox-https-arrayBuffer-256M-3" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --https
"$Q" "$O/tls-firefox-http-arrayBuffer-256M-3" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" 
"$Q" "$O/tls-firefox-https-reader-discard-256M-3" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" --https
"$Q" "$O/tls-firefox-http-reader-discard-256M-3" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/ff-run.mjs" 
