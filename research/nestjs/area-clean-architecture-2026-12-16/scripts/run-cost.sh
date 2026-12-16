#!/usr/bin/env bash
# P6: what the rings cost in files and lines. "Before" is the flat orders area of the earlier lab
# (research/nestjs/area-public-surface-2026-12-16/shop/d-internal), which this script only reads.
# Usage (from the lab folder): bash scripts/lab.sh cost
set -euo pipefail
. scripts/lib.sh
OLD=$LAB/../area-public-surface-2026-12-16/shop/d-internal
BEFORE=$OLD/src/areas/orders
AFTER=$SHOP/src/areas/orders
header "P6: files and lines of the orders area, flat (before) and with rings (after); counted with find and wc -l"
count() { # count <folder>: files and lines, and the same without the unit tests
  local d=$1
  echo "files: $(find "$d" -type f | wc -l); lines: $(find "$d" -type f -exec cat {} + | wc -l)"
  echo "without *.spec.ts -> files: $(find "$d" -type f ! -name '*.spec.ts' | wc -l); lines: $(find "$d" -type f ! -name '*.spec.ts' -exec cat {} + | wc -l)"
}
list() { (cd "$1" && find . -type f | sort | while read -r f; do printf '%5s  %s\n' "$(wc -l < "$f")" "${f#./}"; done); }
h "before: flat (shop/d-internal of the earlier lab)"
count "$BEFORE"; list "$BEFORE"
h "after: rings"
count "$AFTER"; list "$AFTER"
h "after, per place"
for part in domain application adapters; do echo "$part/: $(find "$AFTER/$part" -type f | wc -l) files, $(find "$AFTER/$part" -type f -exec cat {} + | wc -l) lines"; done
echo "the area folder itself (the public files): $(find "$AFTER" -maxdepth 1 -type f | wc -l) files, $(find "$AFTER" -maxdepth 1 -type f -exec cat {} + | wc -l) lines"
h "the wiring module"
echo "before: orders.module.ts $(wc -l < "$BEFORE/orders.module.ts") lines, $(grep -c '^import ' "$BEFORE/orders.module.ts") import statements, useFactory: $(grep -c useFactory "$BEFORE/orders.module.ts" || true)"
echo "after : orders.module.ts $(wc -l < "$AFTER/orders.module.ts") lines, $(grep -c '^import ' "$AFTER/orders.module.ts") import statements, useFactory: $(grep -c useFactory "$AFTER/orders.module.ts" || true)"
h "the rule files (for the whole service)"
for f in .dependency-cruiser.cjs eslint.config.mjs eslint.core.config.mjs; do echo "$f: before $(wc -l < "$OLD/$f") lines, after $(wc -l < "$SHOP/$f") lines"; done
h "files outside the orders area, compared with the earlier lab's tree"
echo "new: src/kernel/transaction.ts ($(wc -l < "$SHOP/src/kernel/transaction.ts") lines)"
for f in kernel/index.ts platform/database/tx.ts platform/database/index.ts api.module.ts worker.module.ts areas/inventory/inventory.service.ts areas/payments/payments.service.ts; do
  if cmp -s "$OLD/src/$f" "$SHOP/src/$f"; then echo "unchanged: src/$f"; else echo "changed  : src/$f"; fi
done
echo "files under src/ and test/ outside src/areas/orders that differ or exist on one side only: $(diff -rq "$OLD/src" "$SHOP/src" -x orders | wc -l) under src/, $(diff -rq "$OLD/test" "$SHOP/test" | wc -l) under test/"
