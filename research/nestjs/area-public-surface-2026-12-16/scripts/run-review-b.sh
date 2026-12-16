#!/usr/bin/env bash
# Review re-run for option B: slips the first run did not try, and a list entry that names no file.
# Usage (from the lab folder): bash scripts/lab.sh review-b
set -euo pipefail
. scripts/lib.sh
cd "$SHOP/bc-files"
tsc() { "$BIN/tsc" "$@"; }
eslint() { "$BIN/eslint" "$@"; }
depcruise() { "$BIN/depcruise" "$@"; }
version_of() { sed -n 's/.*"version": "\(.*\)".*/\1/p' "$SHOP/node_modules/$1/package.json" | head -1; }
header "Review re-run, option B (shop/bc-files, area-public-files.json). TypeScript $(tsc -v | cut -d' ' -f2), ESLint $(eslint -v), eslint-plugin-boundaries $(version_of eslint-plugin-boundaries), dependency-cruiser $(depcruise --version)"
echo "# rule files: eslint.b.config.mjs, eslint.core.b.config.mjs, .dependency-cruiser.b.cjs; one run per probe"
four() {
  local out
  set +e
  printf 'tsc (type-check)          : '; out=$(tsc -p tsconfig.json 2>&1); echo "exit $? $(echo "$out" | head -1)"
  printf 'eslint boundaries plugin  : '; out=$(eslint -c eslint.b.config.mjs src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'eslint no-restricted-imp. : '; out=$(eslint -c eslint.core.b.config.mjs src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'dependency-cruiser        : '; out=$(depcruise src test --config .dependency-cruiser.b.cjs 2>&1); echo "exit $? $(echo "$out" | grep -E '^ +error |no dependency violations' | head -1 | sed -E 's/ +/ /g')"
  set -e
}
ADDED=()
add() {
  local path=$1; shift
  mkdir -p "$(dirname "$path")"; printf '%s\n' "$@" > "$path"; ADDED+=("$path")
  printf '+ %s\n' "$path"; printf '    %s\n' "$@"
}
cleanup() { for f in "${ADDED[@]}"; do rm -f "${f:?}"; done; ADDED=(); }

h "S1 a private helper whose name starts with the name of a public file"
add src/areas/orders/orders.service.helper.ts "export function priceWithTax(cents: number): number {" "  return Math.round(cents * 1.1);" "}"
add src/s1-outside.ts "import { priceWithTax } from './areas/orders/orders.service.helper';" "export const s1 = priceWithTax(100);"
four; cleanup

h "S2 a private file with the name of a public file, one folder down"
add src/areas/orders/dto/orders.config.ts "export const ORDERS_DTO_DEFAULTS = { maxQty: 1 };"
add src/s2-outside.ts "import { ORDERS_DTO_DEFAULTS } from './areas/orders/dto/orders.config';" "export const s2 = ORDERS_DTO_DEFAULTS.maxQty;"
four; cleanup

h "S3 the list names a file that does not exist (orders.events.ts); the tree is otherwise clean"
cp area-public-files.json area-public-files.json.saved
sed -i 's#"orders.config.ts"\]#"orders.config.ts", "orders.events.ts"]#' area-public-files.json; echo "~ area-public-files.json: $(grep orders area-public-files.json | sed 's/^ *//')"
echo "src/areas/orders/orders.events.ts exists: $([ -e src/areas/orders/orders.events.ts ] && echo yes || echo no)"
four

h "S4 with that entry still in the list, a helper is created under that name and a program root imports it"
add src/areas/orders/orders.events.ts "export const ORDER_EVENTS = ['orders.order-placed.v1'] as const;"
add src/s4-outside.ts "import { ORDER_EVENTS } from './areas/orders/orders.events';" "export const s4 = ORDER_EVENTS.length;"
four; cleanup
mv area-public-files.json.saved area-public-files.json

h "after every probe: the tree is clean again"
run depcruise src test --config .dependency-cruiser.b.cjs
