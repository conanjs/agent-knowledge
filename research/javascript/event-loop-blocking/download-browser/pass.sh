#!/bin/sh
# pass.sh (area download-browser): the Phase 2 pass. Run from the lab folder: sh download-browser/pass.sh
# Each line is one run through tools/quiet.sh (lab lock, load gate, uptime before/after, .out/.err/.rc/.load).
# Outputs: download-browser/out/<browser>-<variant>-<size>[-r<rate>][-<extra>]-<n>.* and trace-<browser>-….*
# Read them with: node download-browser/summarize.mjs download-browser/out [filter-regex] [--trace]
# Headless part: 118 runs; in the preliminary rounds a run took about 4.5 to 5 s on average (the 50 MB/s cases
# about 9 s, the gzip cases 6 to 8 s) plus quiet.sh's 2 s pause, so about 14 minutes on a quiet machine. Largest page memory: about 512 MiB (reader-keep-join 256M); blob 1G is
# held by the browser process (Chrome: in memory up to 2 GB on 64-bit desktop, then on disk in the throwaway profile).
# The case of each run: download-browser/case.sh (variants explained in dlb-main.mjs and dlb-worker.mjs).
# Two cases added on 2026-12-03 11:23–11:56 (HTTPS and browser-saved downloads): download-browser/pass-extra.sh (Chrome, Edge),
# pass-extra-firefox.sh (Firefox, ff-run.mjs) and pass-extra-webkit.sh (WebKit downloads, wk-run.mjs).
# Tracker T-171 (2026-12-03 13:31–14:06): WebKit over HTTPS and the 1 GiB WebKit download: pass-extra-webkit2.sh.
# Response header: Cache-Control: no-cache unless the case says nostore (then no-store, which turns off Chrome's eager
# BufferingBytesConsumer). gzip bodies are random hex text, about 1.8:1 (routes.mjs builds them before the browser starts,
# about 4 s for 256 MiB).
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"
D="$LAB/download-browser"
O="$D/out"
C="sh $D/case.sh"
# ---- headless: Chrome 158, core cases x3 ----
"$Q" "$O/chrome-calib-0-1" $C chrome calib 0
"$Q" "$O/chrome-calib-0-2" $C chrome calib 0
"$Q" "$O/chrome-calib-0-3" $C chrome calib 0
"$Q" "$O/chrome-arrayBuffer-256M-1" $C chrome arrayBuffer 256M
"$Q" "$O/chrome-arrayBuffer-256M-2" $C chrome arrayBuffer 256M
"$Q" "$O/chrome-arrayBuffer-256M-3" $C chrome arrayBuffer 256M
"$Q" "$O/chrome-blob-256M-1" $C chrome blob 256M
"$Q" "$O/chrome-blob-256M-2" $C chrome blob 256M
"$Q" "$O/chrome-blob-256M-3" $C chrome blob 256M
"$Q" "$O/chrome-text-256M-1" $C chrome text 256M
"$Q" "$O/chrome-text-256M-2" $C chrome text 256M
"$Q" "$O/chrome-text-256M-3" $C chrome text 256M
"$Q" "$O/chrome-json-64M-1" $C chrome json 64M
"$Q" "$O/chrome-json-64M-2" $C chrome json 64M
"$Q" "$O/chrome-json-64M-3" $C chrome json 64M
"$Q" "$O/chrome-reader-discard-256M-1" $C chrome reader-discard 256M
"$Q" "$O/chrome-reader-discard-256M-2" $C chrome reader-discard 256M
"$Q" "$O/chrome-reader-discard-256M-3" $C chrome reader-discard 256M
"$Q" "$O/chrome-arrayBuffer-blocked-after-call-256M-1" $C chrome arrayBuffer-blocked-after-call 256M
"$Q" "$O/chrome-arrayBuffer-blocked-after-call-256M-2" $C chrome arrayBuffer-blocked-after-call 256M
"$Q" "$O/chrome-arrayBuffer-blocked-after-call-256M-3" $C chrome arrayBuffer-blocked-after-call 256M
"$Q" "$O/chrome-worker-arrayBuffer-transfer-256M-1" $C chrome worker-arrayBuffer-transfer 256M
"$Q" "$O/chrome-worker-arrayBuffer-transfer-256M-2" $C chrome worker-arrayBuffer-transfer 256M
"$Q" "$O/chrome-worker-arrayBuffer-transfer-256M-3" $C chrome worker-arrayBuffer-transfer 256M
"$Q" "$O/chrome-worker-arrayBuffer-clone-256M-1" $C chrome worker-arrayBuffer-clone 256M
"$Q" "$O/chrome-worker-arrayBuffer-clone-256M-2" $C chrome worker-arrayBuffer-clone 256M
"$Q" "$O/chrome-worker-arrayBuffer-clone-256M-3" $C chrome worker-arrayBuffer-clone 256M
"$Q" "$O/chrome-worker-json-clone-64M-1" $C chrome worker-json-clone 64M
"$Q" "$O/chrome-worker-json-clone-64M-2" $C chrome worker-json-clone 64M
"$Q" "$O/chrome-worker-json-clone-64M-3" $C chrome worker-json-clone 64M
# ---- headless: Chrome 158, other cases x1 ----
"$Q" "$O/chrome-arrayBuffer-64M-1" $C chrome arrayBuffer 64M
"$Q" "$O/chrome-blob-late-256M-1" $C chrome blob-late 256M
"$Q" "$O/chrome-blob-arrayBuffer-256M-1" $C chrome blob-arrayBuffer 256M
"$Q" "$O/chrome-json-split-64M-1" $C chrome json-split 64M
"$Q" "$O/chrome-reader-keep-join-256M-1" $C chrome reader-keep-join 256M
"$Q" "$O/chrome-xhr-arraybuffer-256M-1" $C chrome xhr-arraybuffer 256M
"$Q" "$O/chrome-worker-json-bytes-64M-1" $C chrome worker-json-bytes 64M
"$Q" "$O/chrome-arrayBuffer-main-blocked-256M-1" $C chrome arrayBuffer-main-blocked 256M
"$Q" "$O/chrome-worker-main-blocked-256M-1" $C chrome worker-main-blocked 256M
"$Q" "$O/chrome-worker-start-main-blocked-256M-1" $C chrome worker-start-main-blocked 256M
"$Q" "$O/chrome-arrayBuffer-256M-r50000000-1" $C chrome arrayBuffer 256M 50000000
"$Q" "$O/chrome-reader-discard-256M-r50000000-1" $C chrome reader-discard 256M 50000000
"$Q" "$O/chrome-arrayBuffer-256M-gzip-1" $C chrome arrayBuffer 256M 0 gzip
"$Q" "$O/chrome-arrayBuffer-256M-gzip+rscd-1" $C chrome arrayBuffer 256M 0 gzip,rscd
"$Q" "$O/chrome-blob-1G-1" $C chrome blob 1G
"$Q" "$O/chrome-reader-discard-1G-1" $C chrome reader-discard 1G
"$Q" "$O/chrome-arrayBuffer-256M-nostore-1" $C chrome arrayBuffer 256M 0 nostore
"$Q" "$O/chrome-blob-late-256M-nostore-1" $C chrome blob-late 256M 0 nostore
"$Q" "$O/chrome-text-256M-nostore-1" $C chrome text 256M 0 nostore
"$Q" "$O/chrome-reader-discard-256M-nostore-1" $C chrome reader-discard 256M 0 nostore
# ---- headless: Firefox 161 (privacy.reduceTimerPrecision=false, set by the runner), core cases x3 ----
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
# ---- headless: Firefox 161, other cases x1 ----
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
# ---- headless: Edge 158 (Chromium), core cases x1 ----
"$Q" "$O/edge-calib-0-1" $C edge calib 0
"$Q" "$O/edge-arrayBuffer-256M-1" $C edge arrayBuffer 256M
"$Q" "$O/edge-blob-256M-1" $C edge blob 256M
"$Q" "$O/edge-text-256M-1" $C edge text 256M
"$Q" "$O/edge-json-64M-1" $C edge json 64M
"$Q" "$O/edge-reader-discard-256M-1" $C edge reader-discard 256M
"$Q" "$O/edge-arrayBuffer-blocked-after-call-256M-1" $C edge arrayBuffer-blocked-after-call 256M
"$Q" "$O/edge-worker-arrayBuffer-transfer-256M-1" $C edge worker-arrayBuffer-transfer 256M
"$Q" "$O/edge-worker-arrayBuffer-clone-256M-1" $C edge worker-arrayBuffer-clone 256M
"$Q" "$O/edge-worker-json-clone-64M-1" $C edge worker-json-clone 64M
# ---- headless: Chrome traces over the DevTools protocol (tracing slows the page: use them to attribute work, not for times) ----
"$Q" "$O/trace-chrome-idle-0-1" env DLB_CASE='{"variant":"idle","size":"0","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-blob-256M-1" env DLB_CASE='{"variant":"blob","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-blob-late-256M-1" env DLB_CASE='{"variant":"blob-late","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-reader-discard-256M-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-text-256M-1" env DLB_CASE='{"variant":"text","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-xhr-arraybuffer-256M-1" env DLB_CASE='{"variant":"xhr-arraybuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-worker-arrayBuffer-transfer-256M-1" env DLB_CASE='{"variant":"worker-arrayBuffer-transfer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-worker-arrayBuffer-clone-256M-1" env DLB_CASE='{"variant":"worker-arrayBuffer-clone","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-json-64M-1" env DLB_CASE='{"variant":"json","size":"64M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-worker-json-clone-64M-1" env DLB_CASE='{"variant":"worker-json-clone","size":"64M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-arrayBuffer-256M-nostore-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":"nostore"}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-blob-late-256M-nostore-1" env DLB_CASE='{"variant":"blob-late","size":"256M","rate":0,"extra":"nostore"}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-reader-discard-256M-nostore-1" env DLB_CASE='{"variant":"reader-discard","size":"256M","rate":0,"extra":"nostore"}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-arrayBuffer-256M-gzip-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":"gzip"}' node "$D/trace-run.mjs" --browser=chrome
"$Q" "$O/trace-chrome-arrayBuffer-256M-gzip+rscd-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":"gzip,rscd"}' node "$D/trace-run.mjs" --browser=chrome --browser-flags=--enable-features=RendererSideContentDecoding
"$Q" "$O/trace-edge-arrayBuffer-256M-1" env DLB_CASE='{"variant":"arrayBuffer","size":"256M","rate":0,"extra":""}' node "$D/trace-run.mjs" --browser=edge

# WINDOWED
# Not run in Phase 1 (V: headless now, windowed later). Needs the screen unlocked (NEEDS_SCREEN=1 makes quiet.sh wait for it);
# the runner takes the lab lock itself and allows one browser window at a time.
# Chrome 158 in a visible, focused window: the core cases x1, to compare with headless.
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-calib-0-1" env MODE=focused $C chrome calib 0
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-arrayBuffer-256M-1" env MODE=focused $C chrome arrayBuffer 256M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-blob-256M-1" env MODE=focused $C chrome blob 256M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-text-256M-1" env MODE=focused $C chrome text 256M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-json-64M-1" env MODE=focused $C chrome json 64M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-reader-discard-256M-1" env MODE=focused $C chrome reader-discard 256M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-arrayBuffer-blocked-after-call-256M-1" env MODE=focused $C chrome arrayBuffer-blocked-after-call 256M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-worker-arrayBuffer-transfer-256M-1" env MODE=focused $C chrome worker-arrayBuffer-transfer 256M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-worker-arrayBuffer-clone-256M-1" env MODE=focused $C chrome worker-arrayBuffer-clone 256M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-worker-json-clone-64M-1" env MODE=focused $C chrome worker-json-clone 64M
NEEDS_SCREEN=1 "$Q" "$O/chrome-focused-worker-main-blocked-256M-1" env MODE=focused $C chrome worker-main-blocked 256M
# WebKit (Playwright build 2311, WebKit 625.1.21+), windowed only. worker-main-blocked and worker-start-main-blocked test the
# source reading (WorkerThreadableLoader) that a worker's fetch is loaded through the page's main thread.
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-calib-0-1" env MODE=visible $C webkit calib 0
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-arrayBuffer-256M-1" env MODE=visible $C webkit arrayBuffer 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-blob-256M-1" env MODE=visible $C webkit blob 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-text-256M-1" env MODE=visible $C webkit text 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-json-64M-1" env MODE=visible $C webkit json 64M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-reader-discard-256M-1" env MODE=visible $C webkit reader-discard 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-arrayBuffer-blocked-after-call-256M-1" env MODE=visible $C webkit arrayBuffer-blocked-after-call 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-worker-arrayBuffer-transfer-256M-1" env MODE=visible $C webkit worker-arrayBuffer-transfer 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-worker-arrayBuffer-clone-256M-1" env MODE=visible $C webkit worker-arrayBuffer-clone 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-worker-json-clone-64M-1" env MODE=visible $C webkit worker-json-clone 64M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-blob-late-256M-1" env MODE=visible $C webkit blob-late 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-reader-keep-join-256M-1" env MODE=visible $C webkit reader-keep-join 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-xhr-arraybuffer-256M-1" env MODE=visible $C webkit xhr-arraybuffer 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-arrayBuffer-main-blocked-256M-1" env MODE=visible $C webkit arrayBuffer-main-blocked 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-worker-main-blocked-256M-1" env MODE=visible $C webkit worker-main-blocked 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-worker-start-main-blocked-256M-1" env MODE=visible $C webkit worker-start-main-blocked 256M
NEEDS_SCREEN=1 "$Q" "$O/webkit-visible-arrayBuffer-256M-gzip-1" env MODE=visible $C webkit arrayBuffer 256M 0 gzip
