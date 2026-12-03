#!/bin/sh
# t167-pass.sh (tracker T-167, 2026-12-03): the 41 headless Firefox lines of pass.sh again, on a quiet machine, into
# download-browser/out-t167/ (the first runs stay in out/). The first runs used LOAD_LIMIT 3.0 and missed the gate in 29
# of 41 runs (load up to 15.3); this pass waits for a one-minute load average below LOAD_LIMIT=2.0, up to LOAD_WAIT=600 s
# per run, with the screen unlocked (NEEDS_SCREEN=1). Run from the lab folder: sh download-browser/t167-pass.sh
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
D="$LAB/download-browser"
O="$D/out-t167"
C="sh $D/case.sh"
mkdir -p "$O"
export NEEDS_SCREEN=1 LOAD_LIMIT=${LOAD_LIMIT:-2.0} LOAD_WAIT=${LOAD_WAIT:-600}
"$Q" "$O/firefox-calib-0-1" $C firefox calib 0
"$Q" "$O/firefox-calib-0-2" $C firefox calib 0
"$Q" "$O/firefox-calib-0-3" $C firefox calib 0
"$Q" "$O/firefox-arrayBuffer-256M-1" $C firefox arrayBuffer 256M
"$Q" "$O/firefox-arrayBuffer-256M-2" $C firefox arrayBuffer 256M
"$Q" "$O/firefox-arrayBuffer-256M-3" $C firefox arrayBuffer 256M
"$Q" "$O/firefox-blob-256M-1" $C firefox blob 256M
"$Q" "$O/firefox-blob-256M-2" $C firefox blob 256M
"$Q" "$O/firefox-blob-256M-3" $C firefox blob 256M
"$Q" "$O/firefox-text-256M-1" $C firefox text 256M
"$Q" "$O/firefox-text-256M-2" $C firefox text 256M
"$Q" "$O/firefox-text-256M-3" $C firefox text 256M
"$Q" "$O/firefox-json-64M-1" $C firefox json 64M
"$Q" "$O/firefox-json-64M-2" $C firefox json 64M
"$Q" "$O/firefox-json-64M-3" $C firefox json 64M
"$Q" "$O/firefox-reader-discard-256M-1" $C firefox reader-discard 256M
"$Q" "$O/firefox-reader-discard-256M-2" $C firefox reader-discard 256M
"$Q" "$O/firefox-reader-discard-256M-3" $C firefox reader-discard 256M
"$Q" "$O/firefox-arrayBuffer-blocked-after-call-256M-1" $C firefox arrayBuffer-blocked-after-call 256M
"$Q" "$O/firefox-arrayBuffer-blocked-after-call-256M-2" $C firefox arrayBuffer-blocked-after-call 256M
"$Q" "$O/firefox-arrayBuffer-blocked-after-call-256M-3" $C firefox arrayBuffer-blocked-after-call 256M
"$Q" "$O/firefox-worker-arrayBuffer-transfer-256M-1" $C firefox worker-arrayBuffer-transfer 256M
"$Q" "$O/firefox-worker-arrayBuffer-transfer-256M-2" $C firefox worker-arrayBuffer-transfer 256M
"$Q" "$O/firefox-worker-arrayBuffer-transfer-256M-3" $C firefox worker-arrayBuffer-transfer 256M
"$Q" "$O/firefox-worker-arrayBuffer-clone-256M-1" $C firefox worker-arrayBuffer-clone 256M
"$Q" "$O/firefox-worker-arrayBuffer-clone-256M-2" $C firefox worker-arrayBuffer-clone 256M
"$Q" "$O/firefox-worker-arrayBuffer-clone-256M-3" $C firefox worker-arrayBuffer-clone 256M
"$Q" "$O/firefox-worker-json-clone-64M-1" $C firefox worker-json-clone 64M
"$Q" "$O/firefox-worker-json-clone-64M-2" $C firefox worker-json-clone 64M
"$Q" "$O/firefox-worker-json-clone-64M-3" $C firefox worker-json-clone 64M
"$Q" "$O/firefox-blob-late-256M-1" $C firefox blob-late 256M
"$Q" "$O/firefox-json-split-64M-1" $C firefox json-split 64M
"$Q" "$O/firefox-reader-keep-join-256M-1" $C firefox reader-keep-join 256M
"$Q" "$O/firefox-xhr-arraybuffer-256M-1" $C firefox xhr-arraybuffer 256M
"$Q" "$O/firefox-worker-json-bytes-64M-1" $C firefox worker-json-bytes 64M
"$Q" "$O/firefox-arrayBuffer-main-blocked-256M-1" $C firefox arrayBuffer-main-blocked 256M
"$Q" "$O/firefox-worker-main-blocked-256M-1" $C firefox worker-main-blocked 256M
"$Q" "$O/firefox-worker-start-main-blocked-256M-1" $C firefox worker-start-main-blocked 256M
"$Q" "$O/firefox-arrayBuffer-256M-r50000000-1" $C firefox arrayBuffer 256M 50000000
"$Q" "$O/firefox-arrayBuffer-256M-gzip-1" $C firefox arrayBuffer 256M 0 gzip
"$Q" "$O/firefox-blob-1G-1" $C firefox blob 1G
