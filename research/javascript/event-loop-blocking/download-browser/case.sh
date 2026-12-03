#!/bin/sh
# case.sh <browser> <variant> <size> [rate] [extra] (area download-browser): run one download case in tools/browser-run.mjs.
#   browser  chrome | edge | firefox | webkit
#   variant  idle | calib | arrayBuffer | blob | blob-late | blob-arrayBuffer | text | json | json-split | reader-discard |
#            reader-keep-join | xhr-arraybuffer | arrayBuffer-main-blocked | arrayBuffer-blocked-after-call |
#            worker-arrayBuffer-transfer | worker-arrayBuffer-clone | worker-json-clone | worker-json-bytes |
#            worker-main-blocked | worker-start-main-blocked   (variants with "json" in the name fetch the JSON body;
#            what each does: the comments in dlb-main.mjs and dlb-worker.mjs)
#   size     64M, 256M, 1G … (bytes; for JSON the approximate body length)
#   rate     bytes per second the server sends at; 0 (default) = as fast as the socket takes it
#   extra    comma list: gzip (gzip-encoded body), nostore (response header Cache-Control: no-store instead of no-cache),
#            rscd (Chromium: --enable-features=RendererSideContentDecoding), coi (--coi)
# MODE=headless (default) | visible | focused  selects the runner's mode (windowed modes only from pass.sh's # WINDOWED part).
LAB=$(cd "$(dirname "$0")/.." && pwd)
b=$1; v=$2; s=$3; r=${4:-0}; x=${5:-}
DLB_CASE="{\"variant\":\"$v\",\"size\":\"$s\",\"rate\":$r,\"extra\":\"$x\"}"; export DLB_CASE
mode=${MODE:-headless}
set -- --browser="$b" --mode="$mode" --module --routes="$LAB/download-browser/routes.mjs" --wait=60000
case "$x" in *coi*) set -- "$@" --coi ;; esac
if [ "$b" = chrome ] || [ "$b" = edge ]; then
  fl="--disable-renderer-backgrounding --disable-background-timer-throttling --disable-backgrounding-occluded-windows"
  case "$x" in *rscd*) fl="$fl --enable-features=RendererSideContentDecoding" ;; esac
  set -- "$@" --browser-flags="$fl"
fi
exec node "$LAB/tools/browser-run.mjs" "$@" "$LAB/download-browser/page.js"
