#!/bin/sh
# prelim.sh (area download-browser): the preliminary headless runs of Phase 1, one repetition each, outputs in prelim/.
# Run from anywhere: sh download-browser/prelim.sh [filter-regex]
# prelim/run1-nostore/ holds the first round (2026-12-03 00:04 to 00:14), made while routes.mjs still answered every body
# with "Cache-Control: no-store"; this script is the second round, with the default "no-cache" header and explicit
# "nostore" cases for comparison.
LAB=$(cd "$(dirname "$0")/.." && pwd); D="$LAB/download-browser"; P="$D/prelim"
F=${1:-.}
run() { name=$1; shift; echo "$name" | grep -Eq "$F" || return 0; echo "[prelim] $name $(date +%H:%M:%S)"; sh "$D/prelim-one.sh" "$P/$name" "$@"; }
C() { b=$1; v=$2; s=$3; r=${4:-0}; x=${5:-}; n="$b-$v-$s"; [ "$r" != 0 ] && n="$n-r$r"; [ -n "$x" ] && n="$n-$(echo "$x" | tr , +)"; run "$n" sh "$D/case.sh" "$b" "$v" "$s" "$r" "$x"; }
T() { b=$1; v=$2; s=$3; r=${4:-0}; x=${5:-}; n="trace-$b-$v-$s"; [ "$r" != 0 ] && n="$n-r$r"; [ -n "$x" ] && n="$n-$(echo "$x" | tr , +)"
  fl=""; case "$x" in *rscd*) fl="--enable-features=RendererSideContentDecoding" ;; esac
  run "$n" env DLB_CASE="{\"variant\":\"$v\",\"size\":\"$s\",\"rate\":$r,\"extra\":\"$x\"}" node "$D/trace-run.mjs" --browser="$b" --browser-flags="$fl"; }
# Round 2 was cut to the cases below on 2026-12-03 00:23 (lock waits made the full list too slow); each part runs inside one
# hold of the lab lock: sh tools/timed.sh sh download-browser/prelim.sh '<filter>' (prelim-one.sh then skips the lock).
if [ -n "$ROUND2" ]; then
  for v in blob-late blob-arrayBuffer text reader-discard reader-keep-join xhr-arraybuffer arrayBuffer-main-blocked arrayBuffer-blocked-after-call \
           worker-arrayBuffer-transfer worker-arrayBuffer-clone worker-main-blocked worker-start-main-blocked; do C chrome $v 256M; done
  for v in json json-split worker-json-clone worker-json-bytes; do C chrome $v 64M; done
  C chrome arrayBuffer 256M 50000000; C chrome reader-discard 256M 50000000; C chrome arrayBuffer 256M 0 gzip; C chrome arrayBuffer 256M 0 gzip,rscd
  C chrome blob 1G; C chrome reader-discard 1G
  C chrome arrayBuffer 256M 0 nostore; C chrome blob-late 256M 0 nostore; C chrome reader-discard 256M 0 nostore; C chrome text 256M 0 nostore
  for v in arrayBuffer blob-late reader-discard text worker-arrayBuffer-transfer; do C edge $v 256M; done
  C firefox calib 0; for v in arrayBuffer blob text reader-discard worker-arrayBuffer-clone arrayBuffer-blocked-after-call worker-start-main-blocked; do C firefox $v 256M; done
  C firefox json 64M; C firefox worker-json-clone 64M
  T chrome idle 0
  for v in arrayBuffer blob-late reader-discard text worker-arrayBuffer-transfer worker-arrayBuffer-clone; do T chrome $v 256M; done
  T chrome json 64M; T chrome arrayBuffer 256M 0 nostore; T chrome blob-late 256M 0 nostore; T chrome arrayBuffer 256M 0 gzip; T chrome arrayBuffer 256M 0 gzip,rscd
  exit 0
fi
for b in chrome firefox edge; do
  C $b calib 0
  C $b arrayBuffer 64M; C $b arrayBuffer 256M
  C $b blob 256M; C $b blob-late 256M; C $b blob-arrayBuffer 256M
  C $b text 256M; C $b json 64M; C $b json-split 64M
  C $b reader-discard 256M; C $b reader-keep-join 256M; C $b xhr-arraybuffer 256M
  C $b arrayBuffer-main-blocked 256M; C $b arrayBuffer-blocked-after-call 256M
  C $b worker-arrayBuffer-transfer 256M; C $b worker-arrayBuffer-clone 256M; C $b worker-json-clone 64M; C $b worker-json-bytes 64M
  C $b worker-main-blocked 256M; C $b worker-start-main-blocked 256M
  C $b arrayBuffer 256M 50000000; C $b reader-discard 256M 50000000
  C $b arrayBuffer 256M 0 gzip
  [ $b = firefox ] || C $b arrayBuffer 256M 0 gzip,rscd
  [ $b = edge ] || { C $b blob 1G; C $b reader-discard 1G; }
  [ $b = firefox ] || { C $b arrayBuffer 256M 0 nostore; C $b blob-late 256M 0 nostore; C $b reader-discard 256M 0 nostore; C $b text 256M 0 nostore; }
done
T chrome idle 0
for v in arrayBuffer blob blob-late reader-discard text json worker-arrayBuffer-transfer worker-arrayBuffer-clone worker-json-clone xhr-arraybuffer; do
  s=256M; case $v in *json*) s=64M ;; esac; T chrome $v $s
done
T chrome arrayBuffer 256M 0 nostore; T chrome blob-late 256M 0 nostore; T chrome reader-discard 256M 0 nostore
T chrome arrayBuffer 256M 50000000; T chrome arrayBuffer 256M 0 gzip; T chrome arrayBuffer 256M 0 gzip,rscd; T edge arrayBuffer 256M
