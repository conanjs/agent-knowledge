#!/bin/sh
# Re-run of the four GC lines of node/pass.sh (2026-12-03 01:30): in the first pass they had a duplicated `node` in the
# command (`$DN node …` → `node node …`) and exited 1 before measuring anything. Same commands, fixed.
LAB=$(cd "$(dirname "$0")/.." && pwd)
Q="$LAB/tools/quiet.sh"; O="$LAB/node/out"
DI="docker run --rm --network none -v $LAB:/lab -w /lab node:24.22.1-bookworm-slim"
cd "$LAB" || exit 1
for n in 1 2 3; do "$Q" "$O/gc-observe-c24-$n" $DI node --expose-gc node/gc-observe.mjs --retain-mb=300; done
"$Q" "$O/gc-trace-gc-c24-1" $DI node --expose-gc --trace-gc node/gc-observe.mjs --retain-mb=300
