#!/bin/sh
# prelim-all.sh: the Phase 1 preliminary matrix (one repetition per case of pass.sh), in batches of at most about 60 s.
# Each batch takes the lab lock through tools/timed.sh; outputs in download-server/prelim/<case>-p1.{out,err,load}.
LAB=$(cd "$(dirname "$0")/.." && pwd); cd "$LAB" || exit 1
B="sh tools/timed.sh sh download-server/prelim-batch.sh"
# extract "name|rt|args" lines of pass.sh into batch arguments "name-p1 rt args"
specs() { sed -n "/^CASES='/,/^'/p; /^GCCASES='/,/^'/p" download-server/pass.sh | grep '|' | grep -E "$1" | awk -F'|' '{print $1"-p1 "$2" "$3}'; }
run_batch() { IFS='
'; set -- $(specs "$1"); unset IFS; $B "$@"; }
for pat in 'calib' '^node-f' '^node-(h|w)' '^node-r' '^bun-f' '^bun-(h|w|r)' '^deno-f' '^deno-(h|w|r)' 'gctrace'; do run_batch "$pat"; done
