#!/usr/bin/env bash
# P7: one service, one set of rule files, an area with rings beside two flat areas.
# Usage (from the lab folder): bash scripts/lab.sh mixed
set -euo pipefail
. scripts/lib.sh
cd "$SHOP"
OLD=../../area-public-surface-2026-12-16/shop/d-internal
tools_header "P7: the mixed service on its clean tree"
h "the areas and their subfolders"
for a in src/areas/*/; do
  echo "$a"
  echo "    public files: $(find "$a" -maxdepth 1 -type f ! -name '*.spec.ts' -printf '%f\n' | sort | tr '\n' ' ')"
  echo "    subfolders (private): $(find "$a" -mindepth 1 -maxdepth 1 -type d -printf '%f/\n' | sort | tr '\n' ' ')"
done
echo "files under src/areas/: $(find src/areas -type f | wc -l); index.ts files under src/areas/: $(find src/areas -name index.ts | wc -l)"
echo "files of inventory and of payments that differ from the earlier lab's d-internal tree: $(diff -rq src/areas/inventory $OLD/src/areas/inventory | wc -l) and $(diff -rq src/areas/payments $OLD/src/areas/payments | wc -l)"
h "the four tools"
run tsc -p tsconfig.json
run eslint -c "$ESL" src test
run eslint -c "$CORE" src test
run depcruise src test --config "$DC"
